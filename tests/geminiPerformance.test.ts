import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { describe, it } from 'node:test';
import { createApp } from '../src/server/app.ts';
import {
  createGeminiService,
  GeminiServiceError,
  type GeminiClientLike,
} from '../src/server/geminiService.ts';

const VALID_PLAN_JSON = JSON.stringify({
  headline: 'Clean Morning Window in San Francisco',
  summary: 'Air quality is favorable for outdoor exercise today.',
  bestWindow: '7:00 AM - 9:00 AM',
  riskLevelLabel: 'Low Risk (UAQI 82)',
  timeBlocks: [
    {
      timeRange: '7:00 AM - 9:00 AM',
      activity: 'Morning walk',
      guidance: 'Ideal window for outdoor walking.',
      precaution: 'Hydrate normally.',
    },
    {
      timeRange: '1:00 PM - 4:00 PM',
      activity: 'Indoor work',
      guidance: 'Keep indoor airflow comfortable during midday.',
      precaution: 'Use sun protection if stepping outside.',
    },
  ],
  recommendations: [
    'Schedule outdoor cardio during the cleanest morning window.',
    'Monitor hourly AQI updates before evening errands.',
  ],
  indoorAirActions: ['Ventilate rooms briefly during clean morning hours.'],
  safetyDisclaimer: 'Educational guidance.',
});

const SAMPLE_PLAN_INPUT = {
  locationLabel: 'San Francisco, CA',
  latitude: 37.7749,
  longitude: -122.4194,
  sensitivityProfile: 'general' as const,
  aqiStandard: 'uaqi' as const,
  currentAqi: 82,
  aqiCategory: 'Excellent air quality',
  dominantPollutant: 'o3',
  pm25Value: 7.4,
  uvIndex: 5,
  bestWindow: '7:00 AM - 9:00 AM',
  plannedActivities: 'Morning walk',
  dataSource: 'sample_baseline' as const,
};

const SAMPLE_CHAT_INPUT = {
  message: 'Is it safe for a 30-minute jog right now?',
  history: [] as Array<{ role: 'user' | 'assistant'; content: string }>,
  context: {
    locationLabel: 'San Francisco, CA',
    dateTime: '2026-11-18T19:00:00Z',
    sensitivityProfile: 'general' as const,
    aqiStandard: 'uaqi' as const,
    aqiValue: 82,
    aqiCategory: 'Excellent air quality',
    dominantPollutant: 'o3',
    pollutantsSummary: 'PM2.5: 7.4 ug/m3',
    uvIndex: 5,
    bestWindow: '7:00 AM - 9:00 AM',
    dataSource: 'sample_baseline' as const,
  },
};

describe('Gemini timeout, retry, and deduplication performance controls', () => {
  it('enforces bounded upstream timeout for Daily Plan without retrying and returns HTTP 504', async () => {
    let attempts = 0;
    let observedSignal: AbortSignal | undefined;

    const hangingClient: GeminiClientLike = {
      models: {
        generateContent: (params) => {
          attempts += 1;
          observedSignal = params.config?.abortSignal;
          return new Promise((_resolve, reject) => {
            params.config?.abortSignal?.addEventListener(
              'abort',
              () => reject(new Error('Request aborted')),
              { once: true },
            );
          });
        },
      },
    };

    const geminiService = createGeminiService({
      getApiKey: () => 'test-key',
      createClient: () => hangingClient,
      planTimeoutMs: 120,
      maxRetries: 1,
      retryDelayMs: 20,
    });

    const app = createApp({ geminiService });
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const started = Date.now();
      const res = await fetch(`http://127.0.0.1:${port}/api/gemini/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(SAMPLE_PLAN_INPUT),
      });
      const elapsedMs = Date.now() - started;

      assert.equal(res.status, 504);
      const body = (await res.json()) as { error: string };
      assert.match(body.error, /timed out/i);
      assert.equal(attempts, 1, 'Timeouts must not be retried');
      assert.equal(observedSignal?.aborted, true, 'Upstream abortSignal must be aborted on timeout');
      assert.ok(elapsedMs < 1_000, `Expected bounded timeout (<1000ms), got ${elapsedMs}ms`);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });

  it('enforces bounded upstream timeout for AI Advisor chat without retrying and returns HTTP 504', async () => {
    let attempts = 0;
    let observedSignal: AbortSignal | undefined;

    const hangingClient: GeminiClientLike = {
      models: {
        generateContent: (params) => {
          attempts += 1;
          observedSignal = params.config?.abortSignal;
          return new Promise(() => {
            // Intentionally never resolves even if signal is ignored
          });
        },
      },
    };

    const geminiService = createGeminiService({
      getApiKey: () => 'test-key',
      createClient: () => hangingClient,
      chatTimeoutMs: 100,
      maxRetries: 1,
      retryDelayMs: 20,
    });

    const app = createApp({ geminiService });
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/api/gemini/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(SAMPLE_CHAT_INPUT),
      });

      assert.equal(res.status, 504);
      const body = (await res.json()) as { error: string };
      assert.match(body.error, /too long to respond/i);
      assert.equal(attempts, 1, 'Chat timeouts must not be retried');
      assert.equal(observedSignal?.aborted, true, 'Upstream abortSignal must be aborted on timeout');
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    }
  });

  it('performs at most one bounded retry on fast transient 503 and disables SDK retries', async () => {
    let attempts = 0;
    let observedSdkRetryAttempts: number | undefined;

    const flakyClient: GeminiClientLike = {
      models: {
        generateContent: async (params) => {
          attempts += 1;
          observedSdkRetryAttempts = params.config?.httpOptions?.retryOptions?.attempts;
          if (attempts === 1) {
            throw new Error('503 Service UNAVAILABLE');
          }
          return { text: VALID_PLAN_JSON };
        },
      },
    };

    const geminiService = createGeminiService({
      getApiKey: () => 'test-key',
      createClient: () => flakyClient,
      planTimeoutMs: 1_500,
      maxRetries: 1,
      retryDelayMs: 20,
    });

    const result = await geminiService.generateDailyPlan(SAMPLE_PLAN_INPUT);
    assert.equal(attempts, 2);
    assert.equal(observedSdkRetryAttempts, 1);
    assert.equal(result.cacheHit, false);
    assert.equal(result.plan.headline, 'Clean Morning Window in San Francisco');
  });

  it('does not retry non-transient 429 quota or 403 auth errors', async () => {
    let attempts = 0;
    let errorToThrow = '429 RESOURCE_EXHAUSTED';

    const failingClient: GeminiClientLike = {
      models: {
        generateContent: async () => {
          attempts += 1;
          throw new Error(errorToThrow);
        },
      },
    };

    const geminiService = createGeminiService({
      getApiKey: () => 'test-key',
      createClient: () => failingClient,
      planTimeoutMs: 1_000,
      maxRetries: 2,
      retryDelayMs: 10,
    });

    await assert.rejects(
      () => geminiService.generateDailyPlan(SAMPLE_PLAN_INPUT),
      (err: unknown) => err instanceof GeminiServiceError && err.statusCode === 429,
    );
    assert.equal(attempts, 1);

    attempts = 0;
    errorToThrow = '403 PERMISSION_DENIED';
    await assert.rejects(
      () => geminiService.chatWithAssistant(SAMPLE_CHAT_INPUT),
      (err: unknown) => err instanceof GeminiServiceError && err.statusCode === 403,
    );
    assert.equal(attempts, 1);
  });

  it('skips retry when remaining timeout budget is insufficient', async () => {
    let attempts = 0;

    const slowFailureClient: GeminiClientLike = {
      models: {
        generateContent: async () => {
          attempts += 1;
          await new Promise((resolve) => setTimeout(resolve, 140));
          throw new Error('503 UNAVAILABLE');
        },
      },
    };

    const geminiService = createGeminiService({
      getApiKey: () => 'test-key',
      createClient: () => slowFailureClient,
      planTimeoutMs: 180,
      maxRetries: 1,
      retryDelayMs: 20,
    });

    await assert.rejects(
      () => geminiService.generateDailyPlan(SAMPLE_PLAN_INPUT),
      (err: unknown) => err instanceof GeminiServiceError && err.statusCode === 502,
    );
    assert.equal(attempts, 1, 'Should not start a second attempt when insufficient budget remains');
  });

  it('deduplicates concurrent identical plan and chat calls, reuses client, and caches repeated chat turns', async () => {
    let clientCreations = 0;
    let planUpstreamCalls = 0;
    let chatUpstreamCalls = 0;

    const slowClient: GeminiClientLike = {
      models: {
        generateContent: async (params) => {
          await new Promise((resolve) => setTimeout(resolve, 60));
          if (params.config?.responseMimeType === 'application/json') {
            planUpstreamCalls += 1;
            return { text: VALID_PLAN_JSON };
          }
          chatUpstreamCalls += 1;
          return {
            text: 'Based on Sample Baseline data (UAQI 82), conditions are safe for a 30-minute jog.',
          };
        },
      },
    };

    const geminiService = createGeminiService({
      getApiKey: () => 'test-key',
      createClient: () => {
        clientCreations += 1;
        return slowClient;
      },
      planTimeoutMs: 2_000,
      chatTimeoutMs: 2_000,
    });

    // Three concurrent identical Daily Plan requests coalesce to 1 upstream Gemini call
    const planResults = await Promise.all([
      geminiService.generateDailyPlan(SAMPLE_PLAN_INPUT),
      geminiService.generateDailyPlan(SAMPLE_PLAN_INPUT),
      geminiService.generateDailyPlan(SAMPLE_PLAN_INPUT),
    ]);
    assert.equal(planUpstreamCalls, 1);
    assert.equal(planResults.every((r) => r.plan.headline === 'Clean Morning Window in San Francisco'), true);

    // Three concurrent identical Chat requests coalesce to 1 upstream Gemini call
    const chatResults = await Promise.all([
      geminiService.chatWithAssistant(SAMPLE_CHAT_INPUT),
      geminiService.chatWithAssistant(SAMPLE_CHAT_INPUT),
      geminiService.chatWithAssistant(SAMPLE_CHAT_INPUT),
    ]);
    assert.equal(chatUpstreamCalls, 1);
    assert.equal(chatResults.every((r) => r.reply.includes('82')), true);

    // Subsequent identical chat request hits short-TTL cache
    const cachedChat = await geminiService.chatWithAssistant(SAMPLE_CHAT_INPUT);
    assert.equal(chatUpstreamCalls, 1);
    assert.ok(cachedChat.reply.includes('82'));

    // Client instance is reused across calls for the same API key
    assert.equal(clientCreations, 1);
  });

  it('aborts orphaned upstream request on sole caller abort without cancelling shared callers', async () => {
    let upstreamAborted = false;
    let callCount = 0;

    const client: GeminiClientLike = {
      models: {
        generateContent: (params) => {
          callCount += 1;
          const currentCall = callCount;
          return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
              resolve({ text: VALID_PLAN_JSON });
            }, 120);
            params.config?.abortSignal?.addEventListener(
              'abort',
              () => {
                clearTimeout(timer);
                if (currentCall === 1) {
                  upstreamAborted = true;
                }
                reject(new Error('Aborted'));
              },
              { once: true },
            );
          });
        },
      },
    };

    const geminiService = createGeminiService({
      getApiKey: () => 'test-key',
      createClient: () => client,
      planTimeoutMs: 2_000,
    });

    // Sole caller aborts -> upstream is aborted immediately
    const soleController = new AbortController();
    const solePromise = geminiService.generateDailyPlan(SAMPLE_PLAN_INPUT, {
      signal: soleController.signal,
    });
    setTimeout(() => soleController.abort(), 30);

    await assert.rejects(
      () => solePromise,
      (err: unknown) => err instanceof GeminiServiceError && err.statusCode === 499,
    );
    assert.equal(upstreamAborted, true);

    // Two concurrent callers: Caller A aborts, Caller B still gets the plan cleanly
    const callerAController = new AbortController();
    const sharedInput = { ...SAMPLE_PLAN_INPUT, plannedActivities: 'Evening bike ride' };
    const promiseA = geminiService.generateDailyPlan(sharedInput, {
      signal: callerAController.signal,
    });
    const promiseB = geminiService.generateDailyPlan(sharedInput);

    setTimeout(() => callerAController.abort(), 30);

    await assert.rejects(
      () => promiseA,
      (err: unknown) => err instanceof GeminiServiceError && err.statusCode === 499,
    );
    const resultB = await promiseB;
    assert.equal(resultB.plan.headline, 'Clean Morning Window in San Francisco');
    assert.equal(callCount, 2);
  });
});
