import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import type { Request, Response } from 'express';
import { createAirQualityService } from '../src/server/airQualityService.ts';
import { createApp } from '../src/server/app.ts';
import { TtlCache } from '../src/server/cache.ts';
import {
  fetchWithTimeout,
  formatCoordCacheKey,
  readMapsErrorResponse,
} from '../src/server/mapsApiUtils.ts';
import { createRateLimiter } from '../src/server/rateLimit.ts';
import { createSolarUvService } from '../src/server/solarUvService.ts';
import {
  extractPm25Value,
  isNearCoordinates,
} from '../src/shared/airQualityUtils.ts';
import { assistantChatRequestSchema } from '../src/shared/validation.ts';

describe('TtlCache LRU and expiration behavior', () => {
  it('tracks hits, misses, LRU eviction at maxEntries, and TTL expiry', async () => {
    const cache = new TtlCache<string>({ maxEntries: 2, defaultTtlMs: 50 });

    assert.equal(cache.get('missing'), undefined);
    assert.equal(cache.misses, 1);

    cache.set('a', 'alpha');
    cache.set('b', 'beta');
    // Touch 'a' so 'b' becomes least-recently used
    assert.equal(cache.get('a'), 'alpha');
    assert.equal(cache.hits, 1);

    cache.set('c', 'gamma');
    assert.equal(cache.size(), 2);
    assert.equal(cache.get('b'), undefined);
    assert.equal(cache.get('a'), 'alpha');
    assert.equal(cache.get('c'), 'gamma');

    await new Promise((resolve) => setTimeout(resolve, 70));
    assert.equal(cache.get('a'), undefined);
    cache.clear();
    assert.equal(cache.size(), 0);
  });
});

describe('Rate limiter middleware', () => {
  it('enforces maxRequests per window, sets Retry-After, and handles array headers', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2, keyPrefix: 'test' });
    let nextCalls = 0;
    let lastStatus = 200;
    const headers: Record<string, string> = {};
    let lastJson: unknown = null;

    const req = {
      headers: { 'x-forwarded-for': ['203.0.113.10, 10.0.0.1'] },
      ip: '127.0.0.1',
    } as unknown as Request;

    const res = {
      setHeader(name: string, val: string) {
        headers[name] = val;
      },
      status(code: number) {
        lastStatus = code;
        return this;
      },
      json(body: unknown) {
        lastJson = body;
        return this;
      },
    } as unknown as Response;

    limiter(req, res, () => {
      nextCalls += 1;
    });
    limiter(req, res, () => {
      nextCalls += 1;
    });
    limiter(req, res, () => {
      nextCalls += 1;
    });

    assert.equal(nextCalls, 2);
    assert.equal(lastStatus, 429);
    assert.ok(Number(headers['Retry-After']) >= 1);
    assert.ok(
      typeof (lastJson as { error?: string })?.error === 'string' &&
        (lastJson as { error: string }).error.includes('Rate limit exceeded'),
    );
  });
});

describe('mapsApiUtils error parsing and bounded upstream timeout', () => {
  it('parses quota errors, redacts secrets in details, and honors ignoreQuotaOnNotFound', async () => {
    const err429 = await readMapsErrorResponse({
      status: 429,
      text: async () =>
        JSON.stringify({
          error: {
            message: 'Quota exceeded for key=AIzaSySecretKey12345678901234567890',
            status: 'RESOURCE_EXHAUSTED',
          },
        }),
    });
    assert.equal(err429.quotaExceeded, true);
    assert.equal(err429.apiDetail.includes('AIzaSySecretKey'), false);
    assert.ok(err429.apiDetail.includes('[REDACTED_API_KEY]'));

    const err404 = await readMapsErrorResponse(
      {
        status: 404,
        text: async () => 'RESOURCE_EXHAUSTED not found',
      },
      { ignoreQuotaOnNotFound: true },
    );
    assert.equal(err404.quotaExceeded, false);
    assert.equal(err404.apiDetail, '');

    assert.equal(formatCoordCacheKey(37.77491, -122.41944), '37.775,-122.419');
  });

  it('aborts stalled upstream fetches via fetchWithTimeout', async () => {
    const stalledFetch: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(init.signal?.reason ?? new Error('aborted'));
        });
      });

    await assert.rejects(
      () => fetchWithTimeout(stalledFetch, 'https://example.invalid', {}, 25),
      /timed out/i,
    );
  });
});

describe('Coordinate proximity, PM2.5 fallback, and chat context sanitization', () => {
  it('checks coordinate proximity and PM2.5 extraction fallback accurately', () => {
    assert.equal(isNearCoordinates(37.7749, -122.4194, 37.7751, -122.4192, 0.01), true);
    assert.equal(isNearCoordinates(37.7749, -122.4194, 34.0522, -118.2437, 0.01), false);
    assert.equal(extractPm25Value(null), 0);
    assert.equal(
      extractPm25Value({
        location: {
          latitude: 0,
          longitude: 0,
          label: 'Test',
          formattedAddress: 'Test',
        },
        dateTime: '2026-11-22T00:00:00Z',
        fetchedAt: '2026-11-22T00:00:00Z',
        regionCode: 'us',
        indexes: [],
        pollutants: [],
        healthRecommendations: {},
        dataSource: 'sample_baseline',
        isDemoFallback: true,
      }),
      12,
    );
  });

  it('sanitizes angle brackets and control chars in assistant history and context', () => {
    const parsed = assistantChatRequestSchema.safeParse({
      message: '<b>Safe?</b>',
      history: [{ role: 'user', content: '<script>x</script> prior\tturn' }],
      context: {
        locationLabel: '<San Francisco>\nCA',
        dateTime: '2026-11-22T12:00:00Z',
        sensitivityProfile: 'general',
        aqiStandard: 'uaqi',
        aqiValue: 80,
        aqiCategory: '<b>Good</b>',
        dominantPollutant: '<pm25>',
        pollutantsSummary: 'PM2.5: <8.1> ug/m3',
        bestWindow: '<7 AM - 9 AM>',
        dataSource: 'live_google_aq',
      },
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.message.includes('<'), false);
      assert.equal(parsed.data.history[0].content.includes('<'), false);
      assert.equal(parsed.data.context.locationLabel, 'San Francisco CA');
      assert.equal(parsed.data.context.dominantPollutant, 'pm25');
    }
  });
});

describe('Additional Express endpoints, security headers, and malformed JSON handling', () => {
  let baseUrl = '';
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;

  before(async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('history:lookup')) {
        return new Response(
          JSON.stringify({
            regionCode: 'us',
            hoursInfo: [
              {
                dateTime: '2026-11-22T10:00:00Z',
                indexes: [
                  {
                    code: 'uaqi',
                    displayName: 'Universal AQI',
                    aqi: 77,
                    aqiDisplay: '77',
                    category: 'Good air quality',
                  },
                ],
              },
              {
                dateTime: '2026-11-22T11:00:00Z',
                indexes: [
                  {
                    code: 'uaqi',
                    displayName: 'Universal AQI',
                    aqi: 81,
                    aqiDisplay: '81',
                    category: 'Excellent air quality',
                  },
                ],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('geocode/location')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                placeId: 'ChIJ_rev',
                formattedAddress: '1 Market St, San Francisco, CA 94105, USA',
                location: { latitude: 37.7937, longitude: -122.3965 },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response('Not found', { status: 404 });
    };

    const app = createApp({
      airQualityService: createAirQualityService({
        getApiKey: () => 'test-maps-key',
        fetchImpl: mockFetch,
      }),
      solarUvService: createSolarUvService({
        getApiKey: () => 'test-maps-key',
        fetchImpl: mockFetch,
      }),
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('serves defensive security headers and hides x-powered-by', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-dns-prefetch-control'), 'off');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('permissions-policy'), 'geolocation=(self)');
  });

  it('returns sanitized JSON 400 instead of HTML on malformed JSON body', async () => {
    const res = await fetch(`${baseUrl}/api/air-quality/current`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"latitude": 37.7, broken',
    });
    assert.equal(res.status, 400);
    assert.ok(res.headers.get('content-type')?.includes('application/json'));
    const body = (await res.json()) as { error: string };
    assert.equal(body.error, 'Invalid JSON request payload.');
  });

  it('POST /api/air-quality/history returns chronological live history and caches it', async () => {
    const res1 = await fetch(`${baseUrl}/api/air-quality/history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 37.7749, longitude: -122.4194 }),
    });
    assert.equal(res1.status, 200);
    const json1 = (await res1.json()) as {
      data: { dataSource: string; hoursInfo: Array<{ dateTime: string }> };
      cacheHit: boolean;
    };
    assert.equal(json1.data.dataSource, 'live_google_aq');
    assert.equal(json1.data.hoursInfo.length, 2);
    assert.equal(json1.cacheHit, false);

    const res2 = await fetch(`${baseUrl}/api/air-quality/history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 37.7749, longitude: -122.4194 }),
    });
    const json2 = (await res2.json()) as { cacheHit: boolean };
    assert.equal(json2.cacheHit, true);
  });

  it('POST /api/geocode/reverse validates coordinates and returns parsed location label', async () => {
    const badRes = await fetch(`${baseUrl}/api/geocode/reverse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 200, longitude: 0 }),
    });
    assert.equal(badRes.status, 400);

    const okRes = await fetch(`${baseUrl}/api/geocode/reverse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 37.7937, longitude: -122.3965 }),
    });
    assert.equal(okRes.status, 200);
    const json = (await okRes.json()) as {
      result: { dataSource: string; formattedAddress: string; label: string };
    };
    assert.equal(json.result.dataSource, 'live_google_geocoding');
    assert.ok(json.result.formattedAddress.includes('San Francisco'));
  });
});
