import { z } from 'zod';
import {
  aqiIndexInfoSchema,
  healthRecommendationsSchema,
  hourlyForecastPointSchema,
  pollutantDetailSchema,
} from '../shared/apiSchemas.ts';

const googleAqLookupResponseSchema = z.object({
  dateTime: z.string().optional(),
  regionCode: z.string().optional(),
  indexes: z.array(aqiIndexInfoSchema).optional(),
  pollutants: z.array(pollutantDetailSchema).optional(),
  healthRecommendations: healthRecommendationsSchema.optional(),
});

const googleAqForecastResponseSchema = z.object({
  regionCode: z.string().optional(),
  hourlyForecasts: z.array(hourlyForecastPointSchema).optional(),
  nextPageToken: z.string().optional(),
});

const googleAqHistoryResponseSchema = z.object({
  regionCode: z.string().optional(),
  hoursInfo: z.array(hourlyForecastPointSchema).optional(),
});

const googleGeocodeResponseSchema = z.object({
  results: z
    .array(
      z.object({
        placeId: z.string().optional(),
        formattedAddress: z.string().optional(),
        location: z
          .object({
            latitude: z.number().optional(),
            longitude: z.number().optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

const solarBuildingInsightsResponseSchema = z.object({
  imageryDate: z
    .object({
      year: z.number().optional(),
      month: z.number().optional(),
      day: z.number().optional(),
    })
    .optional(),
  imageryQuality: z.enum(['HIGH', 'MEDIUM', 'BASE']).optional(),
  solarPotential: z
    .object({
      maxSunshineHoursPerYear: z.number().optional(),
      carbonOffsetFactorKgPerMwh: z.number().optional(),
      wholeRoofStats: z
        .object({
          areaMeters2: z.number().optional(),
          sunshineQuantiles: z.array(z.number()).optional(),
        })
        .optional(),
    })
    .optional(),
});

const weatherCurrentConditionsResponseSchema = z.object({
  currentTime: z.string().optional(),
  isDaytime: z.boolean().optional(),
  uvIndex: z.number().optional(),
  cloudCover: z.number().optional(),
  relativeHumidity: z.number().optional(),
  temperature: z
    .object({
      degrees: z.number().optional(),
      unit: z.string().optional(),
    })
    .optional(),
  weatherCondition: z
    .object({
      description: z
        .object({
          text: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

export type GoogleAqLookupResponse = z.infer<typeof googleAqLookupResponseSchema>;
export type GoogleAqForecastResponse = z.infer<typeof googleAqForecastResponseSchema>;
export type GoogleAqHistoryResponse = z.infer<typeof googleAqHistoryResponseSchema>;
export type GoogleGeocodeResponse = z.infer<typeof googleGeocodeResponseSchema>;
export type SolarBuildingInsightsResponse = z.infer<
  typeof solarBuildingInsightsResponseSchema
>;
export type WeatherCurrentConditionsResponse = z.infer<
  typeof weatherCurrentConditionsResponseSchema
>;

function parseWithSchema<T>(schema: z.ZodType<T>, raw: unknown): T | null {
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Validates a Google Air Quality currentConditions:lookup JSON payload.
 */
export function parseGoogleAqLookupResponse(
  raw: unknown,
): GoogleAqLookupResponse | null {
  return parseWithSchema(googleAqLookupResponseSchema, raw);
}

/**
 * Validates a Google Air Quality forecast:lookup JSON payload.
 */
export function parseGoogleAqForecastResponse(
  raw: unknown,
): GoogleAqForecastResponse | null {
  return parseWithSchema(googleAqForecastResponseSchema, raw);
}

/**
 * Validates a Google Air Quality history:lookup JSON payload.
 */
export function parseGoogleAqHistoryResponse(
  raw: unknown,
): GoogleAqHistoryResponse | null {
  return parseWithSchema(googleAqHistoryResponseSchema, raw);
}

/**
 * Validates a Google Geocoding v4 address/location JSON payload.
 */
export function parseGoogleGeocodeResponse(
  raw: unknown,
): GoogleGeocodeResponse | null {
  return parseWithSchema(googleGeocodeResponseSchema, raw);
}

/**
 * Validates a Google Solar API buildingInsights:findClosest JSON payload.
 */
export function parseSolarBuildingInsightsResponse(
  raw: unknown,
): SolarBuildingInsightsResponse | null {
  return parseWithSchema(solarBuildingInsightsResponseSchema, raw);
}

/**
 * Validates a Google Weather API currentConditions:lookup JSON payload.
 */
export function parseWeatherCurrentConditionsResponse(
  raw: unknown,
): WeatherCurrentConditionsResponse | null {
  return parseWithSchema(weatherCurrentConditionsResponseSchema, raw);
}
