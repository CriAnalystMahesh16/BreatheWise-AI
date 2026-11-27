import { redactSecrets } from './security.ts';

/**
 * Thrown when an upstream async attempt exceeds its bounded wall-clock timeout budget.
 */
export class UpstreamTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Gemini upstream request exceeded ${timeoutMs}ms timeout`);
    this.name = 'UpstreamTimeoutError';
  }
}

/**
 * Thrown when an in-flight async operation is cancelled by the caller's AbortSignal.
 */
export class RequestCancelledError extends Error {
  constructor() {
    super('Gemini request was cancelled by caller');
    this.name = 'RequestCancelledError';
  }
}

/**
 * Detects AbortError/TimeoutError instances and network timeout messages.
 */
export function isAbortLikeError(err: unknown): boolean {
  if (err instanceof Error) {
    if (err.name === 'AbortError' || err.name === 'TimeoutError') {
      return true;
    }
    const lower = err.message.toLowerCase();
    return lower.includes('aborted') || lower.includes('timed out') || lower.includes('etimedout');
  }
  return false;
}

const NON_RETRYABLE_TOKENS = [
  'API_KEY_INVALID',
  'PERMISSION_DENIED',
  'RESOURCE_EXHAUSTED',
  '429',
  '403',
  '400',
  '404',
] as const;

const TRANSIENT_RETRYABLE_TOKENS = [
  '503',
  '500',
  'UNAVAILABLE',
  'INTERNAL',
  'ECONNRESET',
  'EAI_AGAIN',
] as const;

/**
 * Classifies whether an upstream failure is a fast, transient server/network fault safe to retry.
 */
export function isTransientRetryableError(
  err: unknown,
  isDomainError?: (error: unknown) => boolean,
): boolean {
  if (
    err instanceof UpstreamTimeoutError ||
    err instanceof RequestCancelledError ||
    isAbortLikeError(err) ||
    (isDomainError && isDomainError(err))
  ) {
    return false;
  }

  const msg = redactSecrets(err);
  if (NON_RETRYABLE_TOKENS.some((token) => msg.includes(token))) {
    return false;
  }
  return TRANSIENT_RETRYABLE_TOKENS.some((token) => msg.includes(token));
}

/**
 * Waits for `ms` milliseconds unless cancelled early via the optional AbortSignal.
 */
export function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal?.aborted ? Promise.reject(new RequestCancelledError()) : Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new RequestCancelledError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new RequestCancelledError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Races an async attempt against a bounded timeout and upstream cancellation signal.
 */
export async function runAttemptWithTimeout<T>(
  attemptFn: (attemptSignal: AbortSignal, timeoutMs: number) => Promise<T>,
  timeoutMs: number,
  upstreamSignal: AbortSignal,
): Promise<T> {
  if (upstreamSignal.aborted) {
    throw new RequestCancelledError();
  }
  if (timeoutMs <= 0) {
    throw new UpstreamTimeoutError(timeoutMs);
  }

  const attemptController = new AbortController();
  let timedOut = false;

  const onUpstreamAbort = () => {
    attemptController.abort(upstreamSignal.reason);
  };
  upstreamSignal.addEventListener('abort', onUpstreamAbort, { once: true });

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timeoutHandle = setTimeout(() => {
      timedOut = true;
      attemptController.abort(new UpstreamTimeoutError(timeoutMs));
      reject(new UpstreamTimeoutError(timeoutMs));
    }, timeoutMs);
  });

  let onAbortReject: (() => void) | undefined;
  const cancelPromise = new Promise<never>((_resolve, reject) => {
    onAbortReject = () => {
      if (!timedOut) {
        reject(new RequestCancelledError());
      }
    };
    upstreamSignal.addEventListener('abort', onAbortReject, { once: true });
  });

  try {
    const executionPromise = attemptFn(attemptController.signal, timeoutMs);
    // Prevent unhandled rejection if the timeout/cancel race settles first
    executionPromise.catch(() => undefined);
    return await Promise.race([executionPromise, timeoutPromise, cancelPromise]);
  } catch (err) {
    if (timedOut) {
      throw new UpstreamTimeoutError(timeoutMs);
    }
    if (upstreamSignal.aborted) {
      throw new RequestCancelledError();
    }
    if (isAbortLikeError(err)) {
      throw new UpstreamTimeoutError(timeoutMs);
    }
    throw err;
  } finally {
    if (timeoutHandle !== undefined) {
      clearTimeout(timeoutHandle);
    }
    upstreamSignal.removeEventListener('abort', onUpstreamAbort);
    if (onAbortReject) {
      upstreamSignal.removeEventListener('abort', onAbortReject);
    }
  }
}

export interface BoundedRetryOptions<T> {
  totalTimeoutMs: number;
  maxRetries: number;
  retryDelayMs: number;
  upstreamSignal: AbortSignal;
  isDomainError?: (error: unknown) => boolean;
  runAttempt: (attemptSignal: AbortSignal, attemptTimeoutMs: number) => Promise<T>;
}

/**
 * Executes an async operation within a single total wall-clock timeout budget,
 * performing bounded exponential backoff retries only for transient faults when budget remains.
 */
export async function executeWithBoundedTimeoutAndRetry<T>(
  options: BoundedRetryOptions<T>,
): Promise<T> {
  const {
    totalTimeoutMs,
    maxRetries,
    retryDelayMs,
    upstreamSignal,
    isDomainError,
    runAttempt,
  } = options;
  const deadline = Date.now() + totalTimeoutMs;
  const minBudgetForRetryMs = Math.min(5_000, Math.max(50, Math.floor(totalTimeoutMs * 0.35)));
  let lastErr: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (upstreamSignal.aborted) {
      throw new RequestCancelledError();
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new UpstreamTimeoutError(totalTimeoutMs);
    }

    try {
      return await runAttemptWithTimeout(runAttempt, remainingMs, upstreamSignal);
    } catch (err) {
      lastErr = err;

      if (
        attempt === maxRetries ||
        !isTransientRetryableError(err, isDomainError) ||
        upstreamSignal.aborted
      ) {
        throw err;
      }

      const backoffMs = retryDelayMs * Math.pow(2, attempt);
      const remainingAfterBackoff = deadline - Date.now() - backoffMs;
      if (remainingAfterBackoff < minBudgetForRetryMs) {
        throw err;
      }

      await waitWithSignal(backoffMs, upstreamSignal);
    }
  }

  throw lastErr;
}

export interface InFlightEntry<T> {
  promise: Promise<T>;
  upstreamController: AbortController;
  waiters: number;
}

/**
 * Coalesces concurrent identical async requests while tracking per-caller abort signals,
 * aborting the shared upstream work only when all callers disconnect.
 */
export function runDeduplicated<T>(
  inFlightMap: Map<string, InFlightEntry<T>>,
  key: string,
  callerSignal: AbortSignal | undefined,
  factory: (upstreamSignal: AbortSignal) => Promise<T>,
): Promise<T> {
  if (callerSignal?.aborted) {
    return Promise.reject(new RequestCancelledError());
  }

  let entry = inFlightMap.get(key);
  if (!entry) {
    const upstreamController = new AbortController();
    const promise = factory(upstreamController.signal).finally(() => {
      if (inFlightMap.get(key) === entry) {
        inFlightMap.delete(key);
      }
    });
    // Prevent unhandled rejection when the sole caller aborts before upstream settles
    promise.catch(() => undefined);
    entry = {
      promise,
      upstreamController,
      waiters: 0,
    };
    inFlightMap.set(key, entry);
  }

  const activeEntry = entry;
  activeEntry.waiters += 1;

  return new Promise<T>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      callerSignal?.removeEventListener('abort', onCallerAbort);
    };

    const onCallerAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      activeEntry.waiters = Math.max(0, activeEntry.waiters - 1);
      if (activeEntry.waiters === 0 && !activeEntry.upstreamController.signal.aborted) {
        activeEntry.upstreamController.abort(callerSignal?.reason);
      }
      reject(new RequestCancelledError());
    };

    callerSignal?.addEventListener('abort', onCallerAbort, { once: true });

    activeEntry.promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        activeEntry.waiters = Math.max(0, activeEntry.waiters - 1);
        resolve(value);
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        activeEntry.waiters = Math.max(0, activeEntry.waiters - 1);
        reject(err);
      },
    );
  });
}
