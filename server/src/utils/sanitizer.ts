import { z } from 'zod';

export function sanitizeText(input: string, maxLength = 500): string {
  if (!input) return '';
  // Remove control characters (except common whitespace like newlines/tabs)
  let clean = input.split('').filter(char => {
    const code = char.charCodeAt(0);
    return (code >= 32 && code !== 127) || code === 10 || code === 13 || code === 9;
  }).join('');
  // Strip entire script and style blocks including their contents
  clean = clean.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  clean = clean.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');
  // Strip any remaining HTML tags and dangerous schemes
  clean = clean.replace(/<[^>]+>/g, '');
  clean = clean.replace(/javascript:/gi, '');
  clean = clean.replace(/data:text\/html/gi, '');

  // Trim and clamp length
  return clean.trim().slice(0, maxLength);
}

/**
 * Deep-sanitizes input objects against Prototype Pollution, NoSQL injection operators,
 * and malicious parameter injections.
 */
export function sanitizeObject<T>(input: T): T {
  if (input === null || typeof input !== 'object') {
    if (typeof input === 'string') {
      return sanitizeText(input) as unknown as T;
    }
    return input;
  }

  if (Array.isArray(input)) {
    return input.map(sanitizeObject) as unknown as T;
  }

  const cleanObj: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    // Guard against prototype pollution
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    // Guard against NoSQL operator injection ($where, $gt, etc.)
    if (key.startsWith('$')) {
      continue;
    }
    cleanObj[key] = sanitizeObject(value);
  }
  return cleanObj as T;
}

export const locationQuerySchema = z.object({
  latitude: z.coerce.number().min(-90, 'Latitude must be >= -90').max(90, 'Latitude must be <= 90'),
  longitude: z.coerce.number().min(-180, 'Longitude must be >= -180').max(180, 'Longitude must be <= 180'),
});

export const geocodeSearchSchema = z.object({
  query: z.string().min(1, 'Search query cannot be empty').max(100, 'Search query too long'),
});

export const healthProfileSchema = z.object({
  conditions: z.array(z.enum(['asthma', 'copd', 'allergies', 'heart_disease', 'none'])),
  lifestyle: z.array(z.enum(['athlete_outdoor', 'parent_child', 'commuter', 'elderly', 'pregnancy'])),
  sensitivityLevel: z.enum(['low', 'moderate', 'high']),
});

export const dailyPlanRequestSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  profile: healthProfileSchema,
});

export const chatRequestSchema = z.object({
  message: z.string().min(1, 'Message cannot be empty').max(1000, 'Message cannot exceed 1000 characters'),
  history: z.array(
    z.object({
      role: z.enum(['user', 'assistant']),
      content: z.string().max(2000),
      timestamp: z.string().optional()
    })
  ).max(20).optional(),
  context: z.object({
    aqi: z.number().optional(),
    locationName: z.string().max(100).optional(),
    dominantPollutant: z.string().max(50).optional(),
    profile: healthProfileSchema.optional()
  }).optional()
});
