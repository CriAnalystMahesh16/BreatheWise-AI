import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
} from '@google/genai';
import type {
  AssistantReply,
  DailyPlanOutput,
} from '../shared/types.ts';
import { SENSITIVITY_LABELS } from '../shared/airQualityUtils.ts';
import type {
  assistantChatRequestSchema,
  dailyPlanRequestSchema,
} from '../shared/validation.ts';
import type { z } from 'zod';
import { isRecord } from '../shared/errorUtils.ts';
import {
  executeWithBoundedTimeoutAndRetry,
  isAbortLikeError,
  RequestCancelledError,
  runDeduplicated,
  UpstreamTimeoutError,
  type InFlightEntry,
} from './asyncResilience.ts';
import { TtlCache } from './cache.ts';
import {
  hardenAssistantReply,
  redactSecrets,
  STANDARD_CLINICAL_DISCLAIMER,
  summarizeErrorForLog,
  validateAndHardenPlanOutput,
} from './security.ts';

type DailyPlanInput = z.infer<typeof dailyPlanRequestSchema>;
type AssistantChatInput = z.infer<typeof assistantChatRequestSchema>;

const GEMINI_MODEL = 'gemini-4-hydrogen';

export const DEFAULT_PLAN_TIMEOUT_MS = 25_000;
export const DEFAULT_CHAT_TIMEOUT_MS = 20_000;
export const DEFAULT_MAX_RETRIES = 1;
export const DEFAULT_RETRY_DELAY_MS = 300;

export interface GeminiClientLike {
  models: {
    generateContent: (
      params: GenerateContentParameters,
    ) => Promise<{ text?: string }>;
  };
}

export interface GeminiServiceDeps {
  getApiKey?: () => string | undefined;
  createClient?: (apiKey: string) => GeminiClientLike;
  planTimeoutMs?: number;
  chatTimeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
}

export interface GeminiRequestOptions {
  signal?: AbortSignal;
}

export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
  }
}

function isGeminiServiceError(err: unknown): boolean {
  return err instanceof GeminiServiceError;
}

function mapGeminiError(err: unknown, operation: 'plan' | 'chat'): GeminiServiceError {
  if (err instanceof GeminiServiceError) {
    return err;
  }
  if (err instanceof RequestCancelledError) {
    return new GeminiServiceError('The AI request was cancelled before completing.', 499);
  }
  if (err instanceof UpstreamTimeoutError || isAbortLikeError(err)) {
    const message =
      operation === 'plan'
        ? 'The AI daily plan request timed out before completing. Please try again in a moment.'
        : 'The AI Advisor took too long to respond. Please try asking again in a moment.';
    return new GeminiServiceError(message, 504);
  }

  const safeMsg = redactSecrets(err);
  if (safeMsg.includes('API_KEY_INVALID') || safeMsg.includes('PERMISSION_DENIED') || safeMsg.includes('403')) {
    return new GeminiServiceError(
      'Gemini API authentication failed. Verify GEMINI_API_KEY in Settings > Secrets.',
      403,
    );
  }
  if (safeMsg.includes('RESOURCE_EXHAUSTED') || safeMsg.includes('429')) {
    return new GeminiServiceError(
      'Gemini API quota limit reached. Please retry shortly or check Settings > Secrets.',
      429,
    );
  }
  return new GeminiServiceError(
    'Unable to generate AI guidance right now. Please try again in a moment.',
    502,
  );
}

const DAILY_PLAN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    headline: { type: Type.STRING },
    summary: { type: Type.STRING },
    bestWindow: { type: Type.STRING },
    riskLevelLabel: { type: Type.STRING },
    timeBlocks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          timeRange: { type: Type.STRING },
          activity: { type: Type.STRING },
          guidance: { type: Type.STRING },
          precaution: { type: Type.STRING },
        },
        required: ['timeRange', 'activity', 'guidance', 'precaution'],
      },
    },
    recommendations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    indoorAirActions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    safetyDisclaimer: { type: Type.STRING },
  },
  required: [
    'headline',
    'summary',
    'bestWindow',
    'riskLevelLabel',
    'timeBlocks',
    'recommendations',
    'indoorAirActions',
    'safetyDisclaimer',
  ],
};

function buildDailyPlanCacheKey(input: DailyPlanInput): string {
  const aqiBucket = Math.round(input.currentAqi / 10) * 10;
  return [
    input.latitude.toFixed(2),
    input.longitude.toFixed(2),
    input.sensitivityProfile,
    input.aqiStandard,
    aqiBucket,
    input.dominantPollutant.toLowerCase(),
    input.plannedActivities.toLowerCase(),
    input.dataSource,
  ].join('|');
}

function buildDailyPlanPrompt(input: DailyPlanInput): string {
  const profileLabel = SENSITIVITY_LABELS[input.sensitivityProfile];
  return [
    `Location: ${input.locationLabel} (${input.latitude.toFixed(3)}, ${input.longitude.toFixed(3)})`,
    `Data Source: ${input.dataSource === 'live_google_aq' ? 'Live Google Air Quality API' : 'Sample Baseline Reference'}`,
    `Sensitivity Group: ${profileLabel}`,
    `Current AQI (${input.aqiStandard.toUpperCase()}): ${Math.round(input.currentAqi)} (${input.aqiCategory})`,
    `Dominant Pollutant: ${input.dominantPollutant.toUpperCase()}`,
    input.pm25Value !== undefined ? `PM2.5 Concentration: ${input.pm25Value} ug/m3` : '',
    input.uvIndex !== undefined ? `Current UV Index: ${input.uvIndex}` : '',
    `Cleanest Forecasted 2h Outdoor Window: ${input.bestWindow}`,
    `User Planned Activities: ${input.plannedActivities}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildAssistantChatCacheKey(
  input: AssistantChatInput,
  recentHistorySlice: AssistantChatInput['history'],
): string {
  return [
    input.context.locationLabel.toLowerCase(),
    input.context.dateTime,
    input.context.sensitivityProfile,
    input.context.aqiStandard,
    Math.round(input.context.aqiValue),
    input.context.dominantPollutant.toLowerCase(),
    input.context.uvIndex ?? 'na',
    input.context.dataSource,
    recentHistorySlice.map((t) => `${t.role}:${t.content.toLowerCase()}`).join('||'),
    input.message.toLowerCase(),
  ].join('|');
}

function buildGroundedContextBlock(context: AssistantChatInput['context']): string {
  const profileLabel = SENSITIVITY_LABELS[context.sensitivityProfile];
  return [
    `Active Location: ${context.locationLabel}`,
    `Measurement Timestamp: ${context.dateTime}`,
    `Data Source: ${context.dataSource === 'live_google_aq' ? 'Live Google Air Quality API' : 'Sample Baseline'}`,
    `Sensitivity Profile: ${profileLabel}`,
    `Current AQI (${context.aqiStandard.toUpperCase()}): ${context.aqiValue} — ${context.aqiCategory}`,
    `Dominant Pollutant: ${context.dominantPollutant}`,
    `Pollutants Summary: ${context.pollutantsSummary}`,
    context.uvIndex !== undefined ? `Current UV Index: ${context.uvIndex}` : '',
    `Cleanest 2h Forecast Window: ${context.bestWindow}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function createGeminiService(deps: GeminiServiceDeps = {}) {
  const getApiKey = deps.getApiKey ?? (() => process.env.GEMINI_API_KEY);
  const planTimeoutMs = deps.planTimeoutMs ?? DEFAULT_PLAN_TIMEOUT_MS;
  const chatTimeoutMs = deps.chatTimeoutMs ?? DEFAULT_CHAT_TIMEOUT_MS;
  const maxRetries = deps.maxRetries ?? DEFAULT_MAX_RETRIES;
  const retryDelayMs = deps.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;

  const createClient =
    deps.createClient ??
    ((apiKey: string) =>
      new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: Math.max(planTimeoutMs, chatTimeoutMs),
          // Disable SDK-level internal retry loops so retries stay bounded in one place.
          retryOptions: { attempts: 1 },
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      }));

  let cachedApiKey: string | undefined;
  let cachedClient: GeminiClientLike | undefined;

  const planCache = new TtlCache<DailyPlanOutput>({
    maxEntries: 150,
    defaultTtlMs: 20 * 60_000,
  });

  const chatCache = new TtlCache<AssistantReply>({
    maxEntries: 100,
    defaultTtlMs: 5 * 60_000,
  });

  const inFlightPlans = new Map<string, InFlightEntry<DailyPlanOutput>>();
  const inFlightChats = new Map<string, InFlightEntry<AssistantReply>>();

  function getClient(): GeminiClientLike {
    const apiKey = getApiKey();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      throw new GeminiServiceError(
        'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable personalized AI planning.',
        503,
      );
    }
    if (cachedClient && cachedApiKey === apiKey) {
      return cachedClient;
    }
    cachedApiKey = apiKey;
    cachedClient = createClient(apiKey);
    return cachedClient;
  }

  async function generateDailyPlan(
    input: DailyPlanInput,
    options: GeminiRequestOptions = {},
  ): Promise<{
    plan: DailyPlanOutput;
    cacheHit: boolean;
  }> {
    const cacheKey = buildDailyPlanCacheKey(input);
    const cached = planCache.get(cacheKey);
    if (cached) {
      return { plan: cached, cacheHit: true };
    }

    const client = getClient();
    const prompt = buildDailyPlanPrompt(input);

    try {
      const plan = await runDeduplicated(
        inFlightPlans,
        cacheKey,
        options.signal,
        async (upstreamSignal) => {
          const response = await executeWithBoundedTimeoutAndRetry({
            totalTimeoutMs: planTimeoutMs,
            maxRetries,
            retryDelayMs,
            upstreamSignal,
            isDomainError: isGeminiServiceError,
            runAttempt: (attemptSignal, attemptTimeoutMs) =>
              client.models.generateContent({
                model: GEMINI_MODEL,
                contents: prompt,
                config: {
                  abortSignal: attemptSignal,
                  httpOptions: {
                    timeout: attemptTimeoutMs,
                    retryOptions: { attempts: 1 },
                  },
                  systemInstruction:
                    'You are BreatheWise AI, an environmental exposure planner. Produce practical, concise, evidence-aligned daily outdoor and indoor air-quality plans tailored to the given pollutant profile, UV index (when provided), and sensitivity group. Never diagnose medical conditions, never tell users to stop or alter prescribed medications/inhalers, and keep every field concise and factual.',
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                  responseMimeType: 'application/json',
                  responseSchema: DAILY_PLAN_RESPONSE_SCHEMA,
                },
              }),
          });

          const rawJson = (response.text ?? '{}').trim();
          const parsed: unknown = JSON.parse(rawJson);
          if (!isRecord(parsed)) {
            throw new GeminiServiceError('AI plan returned a malformed JSON payload.', 422);
          }
          const candidate: Record<string, unknown> = {
            ...parsed,
            generatedAt: new Date().toISOString(),
            model: GEMINI_MODEL,
          };

          const validated = validateAndHardenPlanOutput(candidate);
          if (!validated.ok) {
            throw new GeminiServiceError(validated.reason, 422);
          }

          planCache.set(cacheKey, validated.plan);
          return validated.plan;
        },
      );

      return { plan, cacheHit: false };
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        throw err;
      }
      if (!(err instanceof RequestCancelledError)) {
        console.error('[geminiService] plan generation failed:', summarizeErrorForLog(err));
      }
      throw mapGeminiError(err, 'plan');
    }
  }

  async function chatWithAssistant(
    input: AssistantChatInput,
    options: GeminiRequestOptions = {},
  ): Promise<AssistantReply> {
    const recentHistorySlice = input.history.slice(-6);
    const chatCacheKey = buildAssistantChatCacheKey(input, recentHistorySlice);

    const cached = chatCache.get(chatCacheKey);
    if (cached) {
      return cached;
    }

    const client = getClient();
    const groundedContextBlock = buildGroundedContextBlock(input.context);

    const recentHistory = recentHistorySlice.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    }));

    const contents = [
      ...recentHistory,
      {
        role: 'user',
        parts: [{ text: input.message }],
      },
    ];

    try {
      return await runDeduplicated(
        inFlightChats,
        chatCacheKey,
        options.signal,
        async (upstreamSignal) => {
          const response = await executeWithBoundedTimeoutAndRetry({
            totalTimeoutMs: chatTimeoutMs,
            maxRetries,
            retryDelayMs,
            upstreamSignal,
            isDomainError: isGeminiServiceError,
            runAttempt: (attemptSignal, attemptTimeoutMs) =>
              client.models.generateContent({
                model: GEMINI_MODEL,
                contents,
                config: {
                  abortSignal: attemptSignal,
                  httpOptions: {
                    timeout: attemptTimeoutMs,
                    retryOptions: { attempts: 1 },
                  },
                  systemInstruction:
                    `You are the BreatheWise AI Air Quality Advisor. Answer concisely (under 180 words unless asked for detail) in clean plain text without Markdown symbols (do not use ** bold markers or # headings), using ONLY the grounded environmental telemetry below. Never fabricate AQI numbers, never diagnose illnesses, and never advise changing prescribed medications or inhalers. Always mention whether the data is Live Google Air Quality API or Sample Baseline if quoting readings.\n\nGROUNDED TELEMETRY:\n${groundedContextBlock}`,
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              }),
          });

          const hardened = hardenAssistantReply(response.text ?? '');
          const reply: AssistantReply = {
            reply: hardened.reply,
            safetyNotice: hardened.safetyNotice || STANDARD_CLINICAL_DISCLAIMER,
            groundedTimestamp: input.context.dateTime,
            model: GEMINI_MODEL,
          };

          if (hardened.safe) {
            chatCache.set(chatCacheKey, reply);
          }

          return reply;
        },
      );
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        throw err;
      }
      if (!(err instanceof RequestCancelledError)) {
        console.error('[geminiService] chat failed:', summarizeErrorForLog(err));
      }
      throw mapGeminiError(err, 'chat');
    }
  }

  return {
    generateDailyPlan,
    chatWithAssistant,
    getCacheStats: () => ({
      planEntries: planCache.size(),
      planHits: planCache.hits,
      chatEntries: chatCache.size(),
      chatHits: chatCache.hits,
    }),
  };
}
