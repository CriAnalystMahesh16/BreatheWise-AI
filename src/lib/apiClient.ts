import { z } from 'zod';
import {
  airQualityForecastSchema,
  airQualityHistorySchema,
  airQualitySnapshotSchema,
  assistantReplySchema,
  dailyPlanApiResponseSchema,
  geocodeLocationResultSchema,
  solarUvTelemetrySchema,
} from '../shared/apiSchemas.ts';
import { isRecord } from '../shared/errorUtils.ts';
import type {
  AirQualityForecast,
  AirQualityHistory,
  AirQualitySnapshot,
  AqiStandard,
  AssistantReply,
  DailyPlanOutput,
  DataSourceKind,
  GeocodeLocationResult,
  SensitivityProfile,
  SolarUvTelemetry,
} from '../shared/types.ts';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly quotaExceeded: boolean;

  constructor(message: string, status: number, quotaExceeded = false) {
    super(message);
    this.status = status;
    this.quotaExceeded = quotaExceeded;
  }
}

function notifyQuotaIfNeeded(quotaExceeded: boolean): void {
  if (quotaExceeded && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

const CLIENT_PLAN_TIMEOUT_MS = 30_000;
const CLIENT_CHAT_TIMEOUT_MS = 25_000;

const geocodeEnvelopeSchema = z.object({
  result: geocodeLocationResultSchema,
  quotaExceeded: z.boolean().optional(),
});

function createTelemetryEnvelopeSchema<T>(dataSchema: z.ZodType<T>) {
  return z.object({
    data: dataSchema,
    quotaExceeded: z.boolean().optional(),
  });
}

const currentAqEnvelopeSchema = createTelemetryEnvelopeSchema(airQualitySnapshotSchema);
const forecastAqEnvelopeSchema = createTelemetryEnvelopeSchema(airQualityForecastSchema);
const historyAqEnvelopeSchema = createTelemetryEnvelopeSchema(airQualityHistorySchema);
const solarUvEnvelopeSchema = createTelemetryEnvelopeSchema(solarUvTelemetrySchema);

async function postJson<T>(
  url: string,
  body: unknown,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<T> {
  let controller: AbortController | undefined;
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  let onExternalAbort: (() => void) | undefined;

  if (timeoutMs && timeoutMs > 0) {
    controller = new AbortController();
    if (signal) {
      if (signal.aborted) {
        controller.abort(signal.reason);
      } else {
        onExternalAbort = () => controller?.abort(signal.reason);
        signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }
    timeoutHandle = setTimeout(() => {
      timedOut = true;
      controller?.abort();
    }, timeoutMs);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller ? controller.signal : signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiClientError(
        'The AI request timed out before completing. Please try again in a moment.',
        504,
      );
    }
    throw err;
  } finally {
    if (timeoutHandle !== undefined) {
      clearTimeout(timeoutHandle);
    }
    if (signal && onExternalAbort) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }

  let payload: Record<string, unknown> = {};
  try {
    const parsed: unknown = await res.json();
    payload = isRecord(parsed) ? parsed : {};
  } catch {
    payload = {};
  }

  const isQuota =
    res.status === 429 ||
    payload.quotaExceeded === true ||
    (typeof payload.error === 'string' && payload.error.includes('RESOURCE_EXHAUSTED'));

  if (!res.ok) {
    if (
      url.includes('/air-quality/') ||
      url.includes('/geocode') ||
      url.includes('/environment/')
    ) {
      notifyQuotaIfNeeded(isQuota);
    }
    throw new ApiClientError(
      typeof payload.error === 'string'
        ? payload.error
        : `Request failed with status ${res.status}`,
      res.status,
      isQuota,
    );
  }

  const validated = schema.safeParse(payload);
  if (!validated.success) {
    throw new ApiClientError(
      'Received an unexpected response format from the server.',
      502,
    );
  }

  return validated.data;
}

async function postTelemetry<T>(
  url: string,
  body: unknown,
  envelopeSchema: z.ZodType<{ data: T; quotaExceeded?: boolean }>,
  signal?: AbortSignal,
): Promise<T> {
  const res = await postJson(url, body, envelopeSchema, signal);
  notifyQuotaIfNeeded(Boolean(res.quotaExceeded));
  return res.data;
}

async function postGeocode(
  url: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<GeocodeLocationResult> {
  const res = await postJson(url, body, geocodeEnvelopeSchema, signal);
  notifyQuotaIfNeeded(Boolean(res.quotaExceeded));
  return res.result;
}

export async function fetchCurrentAirQuality(
  latitude: number,
  longitude: number,
  label?: string,
  signal?: AbortSignal,
): Promise<AirQualitySnapshot> {
  return postTelemetry(
    '/api/air-quality/current',
    { latitude, longitude, label },
    currentAqEnvelopeSchema,
    signal,
  );
}

export async function fetchAirQualityForecast(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<AirQualityForecast> {
  return postTelemetry(
    '/api/air-quality/forecast',
    { latitude, longitude },
    forecastAqEnvelopeSchema,
    signal,
  );
}

export async function fetchAirQualityHistory(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<AirQualityHistory> {
  return postTelemetry(
    '/api/air-quality/history',
    { latitude, longitude },
    historyAqEnvelopeSchema,
    signal,
  );
}

export async function fetchSolarUvTelemetry(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<SolarUvTelemetry> {
  return postTelemetry(
    '/api/environment/solar-uv',
    { latitude, longitude },
    solarUvEnvelopeSchema,
    signal,
  );
}

export async function geocodeLocation(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodeLocationResult> {
  return postGeocode('/api/geocode', { query }, signal);
}

export async function reverseGeocodeCoords(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<GeocodeLocationResult> {
  return postGeocode('/api/geocode/reverse', { latitude, longitude }, signal);
}

export interface GenerateDailyPlanParams {
  locationLabel: string;
  latitude: number;
  longitude: number;
  sensitivityProfile: SensitivityProfile;
  aqiStandard: AqiStandard;
  currentAqi: number;
  aqiCategory: string;
  dominantPollutant: string;
  pm25Value?: number;
  uvIndex?: number;
  bestWindow: string;
  plannedActivities: string;
  dataSource: DataSourceKind;
}

export async function generateDailyPlan(
  params: GenerateDailyPlanParams,
  signal?: AbortSignal,
): Promise<{ plan: DailyPlanOutput; cacheHit: boolean }> {
  return postJson(
    '/api/gemini/plan',
    params,
    dailyPlanApiResponseSchema,
    signal,
    CLIENT_PLAN_TIMEOUT_MS,
  );
}

export interface SendAssistantMessageParams {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: {
    locationLabel: string;
    dateTime: string;
    sensitivityProfile: SensitivityProfile;
    aqiStandard: AqiStandard;
    aqiValue: number;
    aqiCategory: string;
    dominantPollutant: string;
    pollutantsSummary: string;
    uvIndex?: number;
    bestWindow: string;
    dataSource: DataSourceKind;
  };
}

export async function sendAssistantMessage(
  params: SendAssistantMessageParams,
  signal?: AbortSignal,
): Promise<AssistantReply> {
  return postJson(
    '/api/gemini/chat',
    params,
    assistantReplySchema,
    signal,
    CLIENT_CHAT_TIMEOUT_MS,
  );
}
