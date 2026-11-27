import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ApiClientError,
  fetchCurrentAirQuality,
  geocodeLocation,
  sendAssistantMessage,
} from '../src/lib/apiClient.ts';
import { createAirQualityService } from '../src/server/airQualityService.ts';
import {
  parseGoogleAqForecastResponse,
  parseGoogleAqHistoryResponse,
  parseGoogleAqLookupResponse,
  parseGoogleGeocodeResponse,
  parseSolarBuildingInsightsResponse,
  parseWeatherCurrentConditionsResponse,
} from '../src/server/googleApiSchemas.ts';
import { parseMapsApiErrorDetail } from '../src/server/mapsApiUtils.ts';
import { summarizeErrorForLog } from '../src/server/security.ts';
import { createSolarUvService } from '../src/server/solarUvService.ts';
import { hasMeasuredPm25 } from '../src/shared/airQualityUtils.ts';
import type { AirQualitySnapshot } from '../src/shared/types.ts';

async function withMockedFetch(
  mockFetch: typeof fetch,
  run: () => Promise<void>,
): Promise<void> {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFetch;
  try {
    await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

describe('External Google API runtime decoders and malformed-payload fallback', () => {
  it('validates well-formed external Google API payloads and rejects malformed shapes', () => {
    const aq = parseGoogleAqLookupResponse({
      dateTime: '2026-11-26T00:00:00Z',
      regionCode: 'us',
      indexes: [
        {
          code: 'uaqi',
          displayName: 'Universal AQI',
          aqi: 82,
          aqiDisplay: '82',
          category: 'Excellent air quality',
        },
      ],
    });
    assert.ok(aq);
    assert.equal(aq.regionCode, 'us');
    assert.equal(parseGoogleAqLookupResponse({ indexes: 'corrupted' }), null);
    assert.equal(parseGoogleAqLookupResponse(null), null);

    const forecast = parseGoogleAqForecastResponse({
      regionCode: 'us',
      hourlyForecasts: [{ dateTime: '2026-11-26T01:00:00Z' }],
    });
    assert.ok(forecast);
    assert.deepEqual(forecast.hourlyForecasts?.[0]?.indexes, []);
    assert.equal(parseGoogleAqForecastResponse({ hourlyForecasts: [123] }), null);

    const history = parseGoogleAqHistoryResponse({
      regionCode: 'us',
      hoursInfo: [{ dateTime: '2026-11-25T23:00:00Z', indexes: [] }],
    });
    assert.ok(history);
    assert.equal(parseGoogleAqHistoryResponse({ hoursInfo: 'invalid' }), null);

    const geo = parseGoogleGeocodeResponse({
      results: [
        {
          placeId: 'p1',
          formattedAddress: 'Portland, OR, USA',
          location: { latitude: 45.5152, longitude: -122.6784 },
        },
      ],
    });
    assert.ok(geo);
    assert.equal(parseGoogleGeocodeResponse({ results: 'not-array' }), null);

    const solar = parseSolarBuildingInsightsResponse({
      imageryQuality: 'HIGH',
      solarPotential: { maxSunshineHoursPerYear: 1850 },
    });
    assert.ok(solar);
    assert.equal(
      parseSolarBuildingInsightsResponse({ imageryQuality: 'INVALID_TIER' }),
      null,
    );

    const weather = parseWeatherCurrentConditionsResponse({
      uvIndex: 5,
      isDaytime: true,
      temperature: { degrees: 19.5 },
    });
    assert.ok(weather);
    assert.equal(parseWeatherCurrentConditionsResponse({ uvIndex: 'high' }), null);
  });

  it('falls back transparently to sample_baseline when upstream returns HTTP 200 with corrupted JSON shape', async () => {
    const corruptedFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ indexes: 'corrupted', uvIndex: 'bad', imageryQuality: 99 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    const aqService = createAirQualityService({
      getApiKey: () => 'test-key',
      fetchImpl: corruptedFetch,
    });
    const current = await aqService.getCurrentAirQuality(37.7749, -122.4194, 'San Francisco, CA');
    assert.equal(current.data.dataSource, 'sample_baseline');
    assert.equal(current.data.isDemoFallback, true);
    assert.match(current.data.fallbackReason ?? '', /unexpected response format/i);

    const solarService = createSolarUvService({
      getApiKey: () => 'test-key',
      fetchImpl: corruptedFetch,
    });
    const solarUv = await solarService.getSolarUvTelemetry(37.7749, -122.4194);
    assert.equal(solarUv.data.solarDataSource, 'sample_baseline');
    assert.equal(solarUv.data.uvDataSource, 'sample_baseline');
  });

  it('handles non-object JSON error structures safely in parseMapsApiErrorDetail and summarizeErrorForLog', () => {
    assert.equal(parseMapsApiErrorDetail('{"error":"flat-string"}'), '');
    assert.equal(parseMapsApiErrorDetail('null'), '');
    assert.equal(parseMapsApiErrorDetail('[]'), '');
    assert.equal(
      parseMapsApiErrorDetail('{"error":{"message":"Quota exceeded"}}'),
      ' (Quota exceeded)',
    );

    assert.equal(summarizeErrorForLog('{"error":"flat-string"}'), '{"error":"flat-string"}');
    assert.equal(
      summarizeErrorForLog('RPC failed {"error":{"code":403,"status":"PERMISSION_DENIED","message":"Denied"}}'),
      'RPC failed HTTP 403 - PERMISSION_DENIED - Denied',
    );
  });
});

describe('Client apiClient runtime response validation and error handling', () => {
  it('validates well-formed telemetry, geocode, and assistant responses', async () => {
    const validSnapshot: AirQualitySnapshot = {
      location: {
        latitude: 37.7749,
        longitude: -122.4194,
        label: 'San Francisco, CA',
      },
      dateTime: '2026-11-26T00:00:00Z',
      fetchedAt: '2026-11-26T00:00:00Z',
      regionCode: 'us',
      indexes: [
        {
          code: 'uaqi',
          displayName: 'Universal AQI',
          aqi: 80,
          aqiDisplay: '80',
          category: 'Excellent air quality',
        },
      ],
      pollutants: [
        {
          code: 'pm25',
          displayName: 'PM2.5',
          fullName: 'Fine particulate matter',
          concentration: { value: 6.2, units: 'MICROGRAMS_PER_CUBIC_METER' },
        },
      ],
      healthRecommendations: {},
      dataSource: 'live_google_aq',
      isDemoFallback: false,
    };

    await withMockedFetch(
      async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/air-quality/current') {
          return new Response(
            JSON.stringify({ data: validSnapshot, quotaExceeded: false }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url === '/api/geocode') {
          return new Response(
            JSON.stringify({
              result: {
                formattedAddress: 'Seattle, WA, USA',
                label: 'Seattle, WA',
                latitude: 47.6062,
                longitude: -122.3321,
                dataSource: 'live_google_geocoding',
              },
              quotaExceeded: false,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            reply: 'Air quality is clean for a morning walk.',
            safetyNotice: 'Educational guidance only.',
            groundedTimestamp: '2026-11-26T00:00:00Z',
            model: 'gemini-4-hydrogen',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
      async () => {
        const snap = await fetchCurrentAirQuality(37.7749, -122.4194, 'San Francisco, CA');
        assert.equal(snap.regionCode, 'us');
        assert.equal(hasMeasuredPm25(snap), true);
        assert.equal(hasMeasuredPm25(null), false);
        assert.equal(hasMeasuredPm25({ ...snap, pollutants: [] }), false);

        const geo = await geocodeLocation('Seattle, WA');
        assert.equal(geo.label, 'Seattle, WA');

        const reply = await sendAssistantMessage({
          message: 'Can I jog?',
          history: [],
          context: {
            locationLabel: 'San Francisco, CA',
            dateTime: '2026-11-26T00:00:00Z',
            sensitivityProfile: 'general',
            aqiStandard: 'uaqi',
            aqiValue: 80,
            aqiCategory: 'Excellent air quality',
            dominantPollutant: 'pm25',
            pollutantsSummary: 'PM2.5: 6.2 ug/m3',
            bestWindow: '07:00 – 09:00',
            dataSource: 'live_google_aq',
          },
        });
        assert.equal(reply.model, 'gemini-4-hydrogen');
      },
    );
  });

  it('rejects malformed 200 payloads with HTTP 502 ApiClientError and preserves 429 quota metadata', async () => {
    await withMockedFetch(
      async (input) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === '/api/geocode') {
          return new Response(JSON.stringify({ error: 'RESOURCE_EXHAUSTED' }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ data: { broken: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
      async () => {
        await assert.rejects(
          () => fetchCurrentAirQuality(37.7749, -122.4194),
          (err: unknown) =>
            err instanceof ApiClientError &&
            err.status === 502 &&
            /unexpected response format/i.test(err.message),
        );

        await assert.rejects(
          () => geocodeLocation('Seattle, WA'),
          (err: unknown) =>
            err instanceof ApiClientError &&
            err.status === 429 &&
            err.quotaExceeded === true,
        );
      },
    );
  });
});
