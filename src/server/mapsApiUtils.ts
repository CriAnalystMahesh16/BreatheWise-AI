import { isRecord } from '../shared/errorUtils.ts';
import { redactSecrets } from './security.ts';

/**
 * Google Maps Platform AI Studio solution attribution identifier.
 */
export const MAPS_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

/**
 * Resolves the server-side Google Maps Platform API key from environment variables.
 */
export function resolveServerMapsApiKey(): string | undefined {
  return process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY;
}

/**
 * Formats coordinates into a bounded 3-decimal cache key (~110m precision).
 */
export function formatCoordCacheKey(latitude: number, longitude: number): string {
  return `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
}

/**
 * Builds standard headers required for server-side Google Maps Platform REST requests.
 */
export function buildMapsHeaders(
  apiKey: string,
  extraHeaders?: Record<string, string>,
): Record<string, string> {
  return {
    'X-Goog-Api-Key': apiKey,
    'X-Goog-Maps-Solution-ID': MAPS_ATTRIBUTION_ID,
    ...extraHeaders,
  };
}

/**
 * Detects HTTP 429 or Google RPC quota/rate-limit error payloads.
 */
export function isMapsQuotaError(status: number, bodyText: string): boolean {
  return (
    status === 429 ||
    bodyText.includes('RESOURCE_EXHAUSTED') ||
    bodyText.includes('RATE_LIMIT_EXCEEDED')
  );
}

/**
 * Extracts a redacted single-line message suffix from a JSON Google API error body.
 */
export function parseMapsApiErrorDetail(errorText: string): string {
  try {
    const parsedErr: unknown = JSON.parse(errorText);
    if (
      isRecord(parsedErr) &&
      isRecord(parsedErr.error) &&
      typeof parsedErr.error.message === 'string' &&
      parsedErr.error.message.length > 0
    ) {
      return ` (${redactSecrets(parsedErr.error.message)})`;
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return '';
}

export interface MapsErrorResponse {
  status: number;
  errorText: string;
  quotaExceeded: boolean;
  apiDetail: string;
}

/**
 * Reads and parses a non-OK Google Maps Platform REST response into redacted detail and quota flags.
 */
export async function readMapsErrorResponse(
  response: Pick<Response, 'status' | 'text'>,
  options: { ignoreQuotaOnNotFound?: boolean } = {},
): Promise<MapsErrorResponse> {
  const errorText = await response.text();
  const quotaExceeded =
    options.ignoreQuotaOnNotFound && response.status === 404
      ? false
      : isMapsQuotaError(response.status, errorText);

  return {
    status: response.status,
    errorText,
    quotaExceeded,
    apiDetail: parseMapsApiErrorDetail(errorText),
  };
}

/**
 * Default timeout (ms) for server-side Google Maps Platform REST requests.
 */
export const DEFAULT_MAPS_TIMEOUT_MS = 10_000;

/**
 * Executes a fetch request with a bounded AbortController timeout to prevent stalled upstream sockets.
 */
export async function fetchWithTimeout(
  fetchFn: typeof fetch,
  input: string | URL,
  init: RequestInit = {},
  timeoutMs = DEFAULT_MAPS_TIMEOUT_MS,
): Promise<Response> {
  if (timeoutMs <= 0) {
    return fetchFn(input, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`Upstream request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  try {
    return await fetchFn(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}


