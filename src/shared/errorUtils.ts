/**
 * Shared runtime type guards and consistent error message extraction utilities.
 */

/**
 * Checks whether an unknown value is a non-null, non-array object record.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Extracts a user-safe message from an unknown thrown value, falling back to a default string.
 */
export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  return fallback;
}
