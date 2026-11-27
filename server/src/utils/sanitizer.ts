import { z } from 'zod';

export function sanitizeText(input: string, maxLength = 500): string {
  if (!input) return '';
  // Remove control characters (except common whitespace like newlines/tabs)
  let clean = input.split('').filter(char => {
    const code = char.charCodeAt(0);
    return (code >= 32 && code !== 127) || code === 10 || code === 13 || code === 9;
  }).join('');
  // Strip potential script or HTML tags
  clean = clean.replace(/<[^>]*>?/gm, '');
  // Trim and clamp length
  return clean.trim().slice(0, maxLength);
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
