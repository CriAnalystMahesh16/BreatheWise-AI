import { z } from 'zod';
import {
  AQI_STANDARDS,
  DATA_SOURCES,
  HEATMAP_TYPES,
  SENSITIVITY_PROFILES,
} from './types.ts';

/**
 * Blueprint-synchronized field constants (must stay aligned with firebase-blueprint.json & firestore.rules).
 */
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX_LEN: 128,
  DISPLAY_NAME_MAX_LEN: 80,
  LOCATION_LABEL_MAX_LEN: 100,
  FORMATTED_ADDRESS_MAX_LEN: 240,
  PLAN_LOCATION_LABEL_MAX_LEN: 120,
  PLAN_SUMMARY_MAX_LEN: 600,
  PLAN_BEST_WINDOW_MAX_LEN: 160,
  PLAN_RECOMMENDATIONS_MAX_ITEMS: 10,
  CHAT_MESSAGE_MAX_LEN: 800,
  GEOCODE_QUERY_MAX_LEN: 160,
} as const;

/**
 * Strips control characters, angle brackets, and excess whitespace from user-supplied text.
 */
export function sanitizePlainText(raw: string, maxLen: number): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, maxLen);
}

export const coordinatesSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});

export const sensitivityProfileSchema = z.enum(SENSITIVITY_PROFILES);
export const aqiStandardSchema = z.enum(AQI_STANDARDS);
export const dataSourceSchema = z.enum(DATA_SOURCES);
export const heatmapTypeSchema = z.enum(HEATMAP_TYPES);

export const airQualityLookupRequestSchema = coordinatesSchema.extend({
  label: z
    .string()
    .trim()
    .max(BLUEPRINT_LIMITS.LOCATION_LABEL_MAX_LEN)
    .optional()
    .transform((v) =>
      v ? sanitizePlainText(v, BLUEPRINT_LIMITS.LOCATION_LABEL_MAX_LEN) : undefined,
    ),
});

export const geocodeQuerySchema = z.object({
  query: z
    .string()
    .trim()
    .min(2)
    .max(BLUEPRINT_LIMITS.GEOCODE_QUERY_MAX_LEN)
    .transform((v) => sanitizePlainText(v, BLUEPRINT_LIMITS.GEOCODE_QUERY_MAX_LEN)),
});

export const dailyPlanRequestSchema = z.object({
  locationLabel: z
    .string()
    .trim()
    .min(1)
    .max(BLUEPRINT_LIMITS.PLAN_LOCATION_LABEL_MAX_LEN)
    .transform((v) =>
      sanitizePlainText(v, BLUEPRINT_LIMITS.PLAN_LOCATION_LABEL_MAX_LEN),
    ),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  sensitivityProfile: sensitivityProfileSchema,
  aqiStandard: aqiStandardSchema,
  currentAqi: z.number().finite().min(0).max(500),
  aqiCategory: z.string().trim().min(1).max(100),
  dominantPollutant: z.string().trim().min(1).max(32),
  pm25Value: z.number().finite().min(0).max(2000).optional(),
  uvIndex: z.number().finite().min(0).max(20).optional(),
  bestWindow: z.string().trim().min(1).max(160),
  plannedActivities: z
    .string()
    .trim()
    .max(240)
    .optional()
    .transform((v) => (v ? sanitizePlainText(v, 240) : 'Commute and light outdoor walk')),
  dataSource: dataSourceSchema,
});

export const dailyPlanOutputSchema = z.object({
  headline: z.string().trim().min(4).max(140),
  summary: z.string().trim().min(10).max(BLUEPRINT_LIMITS.PLAN_SUMMARY_MAX_LEN),
  bestWindow: z
    .string()
    .trim()
    .min(3)
    .max(BLUEPRINT_LIMITS.PLAN_BEST_WINDOW_MAX_LEN),
  riskLevelLabel: z.string().trim().min(2).max(60),
  timeBlocks: z
    .array(
      z.object({
        timeRange: z.string().trim().min(2).max(60),
        activity: z.string().trim().min(2).max(120),
        guidance: z.string().trim().min(4).max(240),
        precaution: z.string().trim().min(2).max(160),
      }),
    )
    .min(2)
    .max(5),
  recommendations: z
    .array(z.string().trim().min(4).max(200))
    .min(2)
    .max(BLUEPRINT_LIMITS.PLAN_RECOMMENDATIONS_MAX_ITEMS),
  indoorAirActions: z.array(z.string().trim().min(4).max(180)).min(1).max(5),
  safetyDisclaimer: z.string().trim().min(10).max(260),
  generatedAt: z.string(),
  model: z.string(),
});

export const assistantChatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1)
    .max(BLUEPRINT_LIMITS.CHAT_MESSAGE_MAX_LEN)
    .transform((v) => sanitizePlainText(v, BLUEPRINT_LIMITS.CHAT_MESSAGE_MAX_LEN)),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z
          .string()
          .trim()
          .min(1)
          .max(1200)
          .transform((v) => sanitizePlainText(v, 1200)),
      }),
    )
    .max(10)
    .default([]),
  context: z.object({
    locationLabel: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .transform((v) => sanitizePlainText(v, 120)),
    dateTime: z.string().trim().min(4).max(64),
    sensitivityProfile: sensitivityProfileSchema,
    aqiStandard: aqiStandardSchema,
    aqiValue: z.number().finite().min(0).max(500),
    aqiCategory: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .transform((v) => sanitizePlainText(v, 100)),
    dominantPollutant: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .transform((v) => sanitizePlainText(v, 40)),
    pollutantsSummary: z
      .string()
      .trim()
      .max(500)
      .transform((v) => sanitizePlainText(v, 500)),
    uvIndex: z.number().finite().min(0).max(20).optional(),
    bestWindow: z
      .string()
      .trim()
      .max(160)
      .transform((v) => sanitizePlainText(v, 160)),
    dataSource: dataSourceSchema,
  }),
});

export const tileParamsSchema = z.object({
  mapType: heatmapTypeSchema,
  z: z.coerce.number().int().min(0).max(16),
  x: z.coerce.number().int().min(0),
  y: z.coerce.number().int().min(0),
});
