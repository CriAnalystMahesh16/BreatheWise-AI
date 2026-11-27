import { z } from 'zod';
import type {
  AirQualityForecast,
  AirQualityHistory,
  AirQualitySnapshot,
  AqiIndexInfo,
  AssistantReply,
  GeocodeLocationResult,
  HealthRecommendations,
  HourlyForecastPoint,
  PollutantDetail,
  SolarUvTelemetry,
} from './types.ts';
import { dailyPlanOutputSchema, dataSourceSchema } from './validation.ts';

export const aqiColorSchema = z.object({
  red: z.number().optional(),
  green: z.number().optional(),
  blue: z.number().optional(),
  alpha: z.number().optional(),
});

export const aqiIndexInfoSchema: z.ZodType<AqiIndexInfo> = z.object({
  code: z.string(),
  displayName: z.string(),
  aqi: z.number(),
  aqiDisplay: z.string(),
  category: z.string(),
  dominantPollutant: z.string().optional(),
  color: aqiColorSchema.optional(),
});

export const pollutantDetailSchema: z.ZodType<PollutantDetail> = z.object({
  code: z.string(),
  displayName: z.string(),
  fullName: z.string(),
  concentration: z
    .object({
      value: z.number(),
      units: z.string(),
    })
    .optional(),
  additionalInfo: z
    .object({
      sources: z.string().optional(),
      effects: z.string().optional(),
    })
    .optional(),
});

export const healthRecommendationsSchema: z.ZodType<HealthRecommendations> = z.object({
  generalPopulation: z.string().optional(),
  elderly: z.string().optional(),
  lungDiseasePopulation: z.string().optional(),
  heartDiseasePopulation: z.string().optional(),
  athletes: z.string().optional(),
  pregnantWomen: z.string().optional(),
  children: z.string().optional(),
});

export const hourlyForecastPointSchema: z.ZodType<HourlyForecastPoint> = z.object({
  dateTime: z.string(),
  indexes: z.array(aqiIndexInfoSchema).default([]),
  pollutants: z.array(pollutantDetailSchema).optional(),
  healthRecommendations: healthRecommendationsSchema.optional(),
});

export const airQualitySnapshotSchema: z.ZodType<AirQualitySnapshot> = z.object({
  location: z.object({
    latitude: z.number(),
    longitude: z.number(),
    label: z.string(),
    formattedAddress: z.string().optional(),
  }),
  dateTime: z.string(),
  fetchedAt: z.string(),
  regionCode: z.string(),
  indexes: z.array(aqiIndexInfoSchema),
  pollutants: z.array(pollutantDetailSchema),
  healthRecommendations: healthRecommendationsSchema,
  dataSource: dataSourceSchema,
  isDemoFallback: z.boolean(),
  fallbackReason: z.string().optional(),
});

export const airQualityForecastSchema: z.ZodType<AirQualityForecast> = z.object({
  location: z.object({
    latitude: z.number(),
    longitude: z.number(),
  }),
  regionCode: z.string(),
  fetchedAt: z.string(),
  hourlyForecasts: z.array(hourlyForecastPointSchema),
  dataSource: dataSourceSchema,
  isDemoFallback: z.boolean(),
  fallbackReason: z.string().optional(),
});

export const airQualityHistorySchema: z.ZodType<AirQualityHistory> = z.object({
  location: z.object({
    latitude: z.number(),
    longitude: z.number(),
  }),
  regionCode: z.string(),
  fetchedAt: z.string(),
  hoursInfo: z.array(hourlyForecastPointSchema),
  dataSource: dataSourceSchema,
  isDemoFallback: z.boolean(),
  fallbackReason: z.string().optional(),
});

export const solarUvTelemetrySchema: z.ZodType<SolarUvTelemetry> = z.object({
  location: z.object({
    latitude: z.number(),
    longitude: z.number(),
  }),
  fetchedAt: z.string(),
  uvIndex: z.number(),
  isDaytime: z.boolean(),
  cloudCoverPercent: z.number().optional(),
  temperatureC: z.number().optional(),
  relativeHumidityPercent: z.number().optional(),
  weatherSummary: z.string().optional(),
  uvDataSource: z.enum(['live_google_weather', 'sample_baseline']),
  uvIsDemoFallback: z.boolean(),
  uvFallbackReason: z.string().optional(),
  solarDataSource: z.enum(['live_google_solar', 'sample_baseline']),
  solarIsDemoFallback: z.boolean(),
  solarFallbackReason: z.string().optional(),
  maxSunshineHoursPerYear: z.number().optional(),
  medianSunshineHoursPerYear: z.number().optional(),
  carbonOffsetKgPerMwh: z.number().optional(),
  roofAreaMeters2: z.number().optional(),
  imageryQuality: z.enum(['HIGH', 'MEDIUM', 'BASE']).optional(),
  imageryDate: z.string().optional(),
});

export const geocodeLocationResultSchema: z.ZodType<GeocodeLocationResult> = z.object({
  placeId: z.string().optional(),
  formattedAddress: z.string(),
  label: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  dataSource: z.enum(['live_google_geocoding', 'preset_fallback']),
});

export const dailyPlanApiResponseSchema = z.object({
  plan: dailyPlanOutputSchema,
  cacheHit: z.boolean(),
});

export const assistantReplySchema: z.ZodType<AssistantReply> = z.object({
  reply: z.string(),
  safetyNotice: z.string(),
  groundedTimestamp: z.string(),
  model: z.string(),
});
