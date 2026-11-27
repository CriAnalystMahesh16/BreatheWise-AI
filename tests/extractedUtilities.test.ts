import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppHeader } from '../src/components/AppHeader.tsx';
import { SavedPlansSection } from '../src/components/SavedPlansSection.tsx';
import {
  buildPreferencePatch,
  buildSavedLocationPayload,
  buildSavedPlanPayload,
  makeValidDocId,
  parseSavedLocationDoc,
  parseSavedPlanDoc,
  parseUserProfileDoc,
} from '../src/lib/firestoreMappers.ts';
import { getSegmentedButtonClasses } from '../src/lib/uiClasses.ts';
import { createApp } from '../src/server/app.ts';
import {
  executeWithBoundedTimeoutAndRetry,
  type InFlightEntry,
  isAbortLikeError,
  isTransientRetryableError,
  RequestCancelledError,
  runDeduplicated,
  UpstreamTimeoutError,
  waitWithSignal,
} from '../src/server/asyncResilience.ts';
import { createGeocodingService } from '../src/server/geocodingService.ts';
import { getErrorMessage, isRecord } from '../src/shared/errorUtils.ts';
import type { SavedPlanDoc } from '../src/shared/types.ts';

describe('Shared error utilities and runtime type guards', () => {
  it('isRecord distinguishes plain object records from null, arrays, and primitives', () => {
    assert.equal(isRecord({ ok: true }), true);
    assert.equal(isRecord({}), true);
    assert.equal(isRecord(null), false);
    assert.equal(isRecord(undefined), false);
    assert.equal(isRecord(['a', 'b']), false);
    assert.equal(isRecord('text'), false);
    assert.equal(isRecord(42), false);
  });

  it('getErrorMessage extracts non-empty Error messages and falls back safely', () => {
    assert.equal(getErrorMessage(new Error('Upstream timeout'), 'Fallback'), 'Upstream timeout');
    assert.equal(getErrorMessage(new Error('   '), 'Fallback'), 'Fallback');
    assert.equal(getErrorMessage('raw string', 'Fallback'), 'Fallback');
    assert.equal(getErrorMessage(null, 'Fallback'), 'Fallback');
  });
});

describe('Async resilience and deduplication primitives', () => {
  it('classifies abort-like and transient retryable errors accurately', () => {
    const abortErr = new Error('Operation cancelled');
    abortErr.name = 'AbortError';
    assert.equal(isAbortLikeError(abortErr), true);
    assert.equal(isAbortLikeError(new Error('socket timed out')), true);
    assert.equal(isAbortLikeError(new Error('validation failed')), false);
    assert.equal(isAbortLikeError('not-an-error'), false);

    assert.equal(isTransientRetryableError(new Error('503 UNAVAILABLE')), true);
    assert.equal(isTransientRetryableError(new Error('ECONNRESET by peer')), true);
    assert.equal(isTransientRetryableError(new Error('429 RESOURCE_EXHAUSTED')), false);
    assert.equal(isTransientRetryableError(new Error('403 PERMISSION_DENIED')), false);
    assert.equal(isTransientRetryableError(new UpstreamTimeoutError(1000)), false);
    assert.equal(isTransientRetryableError(new RequestCancelledError()), false);
    assert.equal(
      isTransientRetryableError(new Error('503 internal'), () => true),
      false,
    );
  });

  it('waitWithSignal resolves normally and rejects promptly on pre-abort or mid-wait abort', async () => {
    await waitWithSignal(5);

    const preAborted = new AbortController();
    preAborted.abort();
    await assert.rejects(() => waitWithSignal(50, preAborted.signal), RequestCancelledError);

    const midAbort = new AbortController();
    const waitPromise = waitWithSignal(200, midAbort.signal);
    setTimeout(() => midAbort.abort(), 10);
    await assert.rejects(() => waitPromise, RequestCancelledError);
  });

  it('executeWithBoundedTimeoutAndRetry retries transient 503 failures and succeeds within budget', async () => {
    let attempts = 0;
    const controller = new AbortController();

    const value = await executeWithBoundedTimeoutAndRetry({
      totalTimeoutMs: 500,
      maxRetries: 2,
      retryDelayMs: 10,
      upstreamSignal: controller.signal,
      runAttempt: async () => {
        attempts += 1;
        if (attempts === 1) {
          throw new Error('503 UNAVAILABLE');
        }
        return 'recovered';
      },
    });

    assert.equal(value, 'recovered');
    assert.equal(attempts, 2);
  });

  it('runDeduplicated shares one upstream call and aborts upstream only when all callers disconnect', async () => {
    const inFlight = new Map<string, InFlightEntry<string>>();
    let factoryCalls = 0;
    let upstreamAborted = false;

    const c1 = new AbortController();
    const c2 = new AbortController();

    const p1 = runDeduplicated(inFlight, 'shared-key', c1.signal, (upstreamSignal) => {
      factoryCalls += 1;
      upstreamSignal.addEventListener('abort', () => {
        upstreamAborted = true;
      });
      return new Promise<string>((resolve) => {
        setTimeout(() => resolve('shared-result'), 35);
      });
    });

    const p2 = runDeduplicated(inFlight, 'shared-key', c2.signal, () => {
      factoryCalls += 1;
      return Promise.resolve('should-not-run');
    });

    c1.abort();
    await assert.rejects(() => p1, RequestCancelledError);
    assert.equal(upstreamAborted, false);

    const result = await p2;
    assert.equal(result, 'shared-result');
    assert.equal(factoryCalls, 1);
    assert.equal(inFlight.size, 0);
  });
});

describe('Firestore document mappers and write payload builders', () => {
  it('parses valid user profile, saved location, and saved plan documents while rejecting malformed records', () => {
    const profile = parseUserProfileDoc({
      userId: 'uid_123',
      displayName: 'Alex Rivera',
      sensitivityProfile: 'respiratory',
      aqiStandard: 'usa_epa',
      createdAt: undefined,
      updatedAt: 'ts',
    });
    assert.ok(profile);
    assert.equal(profile.createdAt, null);
    assert.equal(profile.aqiStandard, 'usa_epa');
    assert.equal(parseUserProfileDoc({ userId: 'uid_123', aqiStandard: 'invalid' }), null);

    const location = parseSavedLocationDoc({
      locationId: 'loc_1',
      userId: 'uid_123',
      label: 'Seattle, WA',
      formattedAddress: 'Seattle, WA, USA',
      latitude: 47.6062,
      longitude: -122.3321,
      createdAt: null,
      updatedAt: null,
    });
    assert.ok(location);
    assert.equal(location.label, 'Seattle, WA');
    assert.equal(
      parseSavedLocationDoc({ ...location, latitude: 120 }),
      null,
    );

    const plan = parseSavedPlanDoc({
      planId: 'plan_1',
      userId: 'uid_123',
      locationLabel: 'Seattle, WA',
      aqiSnapshot: 84,
      sensitivityProfile: 'general',
      summary: 'Clean morning air for outdoor exercise.',
      bestWindow: '07:00 – 09:00',
      recommendations: ['Walk early'],
      dataSource: 'live_google_aq',
      createdAt: null,
    });
    assert.ok(plan);
    assert.equal(plan.planId, 'plan_1');
    assert.equal(parseSavedPlanDoc({ ...plan, dataSource: 'unknown_source' }), null);
  });

  it('builds minimal preference patches, blueprint-valid IDs, and clamped sanitized write payloads', () => {
    assert.deepEqual(buildPreferencePatch({ aqiStandard: 'usa_epa' }), {
      aqiStandard: 'usa_epa',
    });
    assert.deepEqual(buildPreferencePatch({}), {});

    const docId = makeValidDocId('loc');
    assert.match(docId, /^loc_[a-zA-Z0-9_-]+$/);
    assert.ok(docId.length <= 128);

    const locPayload = buildSavedLocationPayload(
      'uid_1',
      'loc_1',
      {
        label: '<b>Downtown</b>',
        formattedAddress: '',
        latitude: 145,
        longitude: -240,
      },
      'SERVER_TS',
    );
    assert.equal(locPayload.latitude, 90);
    assert.equal(locPayload.longitude, -180);
    assert.equal(locPayload.label, 'bDowntown/b');
    assert.equal(locPayload.formattedAddress, '90.000, -180.000');
    assert.equal(locPayload.createdAt, 'SERVER_TS');

    const planPayload = buildSavedPlanPayload(
      'uid_1',
      'plan_1',
      {
        locationLabel: '   ',
        aqiSnapshot: 620.4,
        sensitivityProfile: 'athletes',
        summary: '<script>alert(1)</script>Run early',
        bestWindow: '',
        recommendations: [
          '   ',
          '<tip>Hydrate</tip>',
          '1',
          '2',
          '3',
          '4',
          '5',
          '6',
          '7',
          '8',
          '9',
          '10',
          '11',
        ],
        dataSource: 'sample_baseline',
      },
      'SERVER_TS',
    );
    assert.equal(planPayload.locationLabel, 'Selected Location');
    assert.equal(planPayload.aqiSnapshot, 500);
    assert.equal(planPayload.bestWindow, 'Morning window');
    assert.equal(planPayload.recommendations.length <= 10, true);
    assert.equal(planPayload.summary.includes('<'), false);
  });
});

describe('Geocoding service caching and fallback behavior', () => {
  it('caches live forward geocode lookups and falls back to presets on upstream errors', async () => {
    let calls = 0;
    const service = createGeocodingService({
      getApiKey: () => 'test-maps-key',
      fetchImpl: async (input) => {
        calls += 1;
        const url = typeof input === 'string' ? input : input.toString();
        if (url.includes('Tokyo')) {
          return new Response(
            JSON.stringify({
              results: [
                {
                  placeId: 'place_tokyo',
                  formattedAddress: 'Tokyo, Japan',
                  location: { latitude: 35.6762, longitude: 139.6503 },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED' } }),
          { status: 429, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });

    const first = await service.geocodeAddress('Tokyo');
    const second = await service.geocodeAddress('tokyo');
    assert.equal(first.result?.dataSource, 'live_google_geocoding');
    assert.equal(second.result?.label, 'Tokyo, Japan');
    assert.equal(calls, 1);
    assert.equal(service.getCacheSize(), 1);

    const fallback = await service.geocodeAddress('San Francisco');
    assert.equal(fallback.quotaExceeded, true);
    assert.equal(fallback.result?.dataSource, 'preset_fallback');
    assert.equal(fallback.result?.label, 'San Francisco, CA');
  });

  it('returns coordinate fallback for reverseGeocode when no API key is configured', async () => {
    const service = createGeocodingService({ getApiKey: () => undefined });
    const res = await service.reverseGeocode(37.7749, -122.4194);
    assert.equal(res.quotaExceeded, false);
    assert.equal(res.result.dataSource, 'preset_fallback');
    assert.equal(res.result.label, '37.775, -122.419');
  });
});

describe('Extracted UI components and Express asyncRoute error boundary', () => {
  it('getSegmentedButtonClasses toggles active, inactive, and icon layout classes', () => {
    const active = getSegmentedButtonClasses(true);
    const inactiveWithIcon = getSegmentedButtonClasses(false, true);
    assert.match(active, /bg-white text-slate-900 shadow-sm/);
    assert.match(inactiveWithIcon, /inline-flex items-center gap-1\.5/);
    assert.match(inactiveWithIcon, /text-slate-600/);
  });

  it('AppHeader and SavedPlansSection render accessible semantic markup', () => {
    const headerHtml = renderToStaticMarkup(
      React.createElement(AppHeader, {
        activeTab: 'forecast',
        onSelectTab: () => undefined,
        user: null,
        onSignIn: () => undefined,
        onSignOut: () => undefined,
      }),
    );
    assert.match(headerHtml, /aria-label="Primary sections"/);
    assert.match(headerHtml, /aria-current="page"/);
    assert.match(headerHtml, /Sign in with Google/);

    const samplePlan: SavedPlanDoc = {
      planId: 'plan_1',
      userId: 'uid_1',
      locationLabel: 'Denver, CO',
      aqiSnapshot: 76,
      sensitivityProfile: 'general',
      summary: 'Good afternoon visibility with light wind.',
      bestWindow: '08:00 – 10:00',
      recommendations: ['Walk before noon'],
      dataSource: 'sample_baseline',
      createdAt: null,
    };
    const plansHtml = renderToStaticMarkup(
      React.createElement(SavedPlansSection, {
        savedPlans: [samplePlan],
        onRemovePlan: () => undefined,
      }),
    );
    assert.match(plansHtml, /Saved Daily Plans \(1\)/);
    assert.match(plansHtml, /Delete saved plan for Denver, CO/);

    const emptyHtml = renderToStaticMarkup(
      React.createElement(SavedPlansSection, {
        savedPlans: [],
        onRemovePlan: () => undefined,
      }),
    );
    assert.equal(emptyHtml, '');
  });

  it('asyncRoute forwards unexpected async rejections to sanitized JSON 500 error middleware', async () => {
    const brokenAirQualityService = {
      getCurrentAirQuality: async () => {
        throw new Error('Synthetic unexpected storage crash');
      },
      getForecast: async () => {
        throw new Error('Unused');
      },
      getHistory: async () => {
        throw new Error('Unused');
      },
      fetchHeatmapTile: async () => ({
        buffer: null,
        status: 500,
        quotaExceeded: false,
      }),
      geocodeAddress: async () => ({ result: null, quotaExceeded: false }),
      reverseGeocode: async () => ({
        result: {
          formattedAddress: '0, 0',
          label: '0, 0',
          latitude: 0,
          longitude: 0,
          dataSource: 'preset_fallback' as const,
        },
        quotaExceeded: false,
      }),
      getCacheStats: () => ({
        currentEntries: 0,
        forecastEntries: 0,
        historyEntries: 0,
        geocodeEntries: 0,
        tileEntries: 0,
      }),
    };

    const app = createApp({ airQualityService: brokenAirQualityService });
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const addr = server.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${addr.port}/api/air-quality/current`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: 37.7749, longitude: -122.4194 }),
      });

      assert.equal(res.status, 500);
      assert.match(res.headers.get('content-type') ?? '', /application\/json/);
      const body = (await res.json()) as { error: string };
      assert.equal(body.error, 'Internal server error.');
      assert.equal(body.error.includes('Synthetic'), false);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
