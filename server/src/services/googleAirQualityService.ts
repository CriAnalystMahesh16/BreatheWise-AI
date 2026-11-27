import { config } from '../config/environment.js';
import { AirQualityData, ForecastResponse, HourlyForecastItem, PollutantDetail } from '../types/index.js';
import { getAQICategory, getAQIMeta } from '../utils/aqiCalculator.js';
import { globalCache, CacheService } from './cacheService.js';
import { generateCalibratedFallbackAQI, generateCalibratedFallbackForecast } from './fallbackData.js';

interface GoogleAirQualityResponse {
  dateTime?: string;
  regionCode?: string;
  indexes?: Array<{
    code?: string;
    displayName?: string;
    aqi?: number;
    aqiDisplay?: string;
    color?: { red: number; green: number; blue: number };
    category?: string;
    dominantPollutant?: string;
  }>;
  pollutants?: Array<{
    code?: string;
    displayName?: string;
    fullName?: string;
    concentration?: {
      value?: number;
      units?: string;
    };
    additionalInfo?: {
      sources?: string;
      effects?: string;
    };
  }>;
  healthRecommendations?: {
    generalPopulation?: string;
    elderly?: string;
    lungDiseasePopulation?: string;
    heartDiseasePopulation?: string;
    athletes?: string;
    pregnantWomen?: string;
    children?: string;
  };
}

interface GoogleForecastResponse {
  hourlyForecasts?: Array<GoogleAirQualityResponse>;
  regionCode?: string;
}

export class GoogleAirQualityService {
  private static readonly CURRENT_API_URL = 'https://airquality.googleapis.com/v1/currentConditions:lookup';
  private static readonly FORECAST_API_URL = 'https://airquality.googleapis.com/v1/forecast:lookup';

  public static async getCurrentConditions(
    lat: number,
    lng: number,
    locationName?: string
  ): Promise<AirQualityData> {
    const cacheKey = CacheService.formatCoordKey(lat, lng, 'aqi_current');
    const cached = globalCache.get<AirQualityData>(cacheKey);
    if (cached) {
      return {
        ...cached,
        cachedAt: new Date().toISOString()
      };
    }

    if (!config.hasGoogleMapsKey) {
      const fallback = generateCalibratedFallbackAQI(lat, lng);
      if (locationName) fallback.locationName = locationName;
      globalCache.set(cacheKey, fallback, config.cacheTtlSeconds * 1000);
      return fallback;
    }

    try {
      const url = `${this.CURRENT_API_URL}?key=${encodeURIComponent(config.googleMapsApiKey)}`;
      const requestPayload = {
        location: {
          latitude: lat,
          longitude: lng
        },
        extraComputations: [
          'HEALTH_RECOMMENDATIONS',
          'DOMINANT_POLLUTANT_CONCENTRATION',
          'POLLUTANT_ADDITIONAL_INFO',
          'POLLUTANT_CONCENTRATION'
        ],
        uaqiColorPalette: 'RED_GREEN'
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestPayload)
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.warn(`[GoogleAirQuality] API returned status ${response.status}: ${errorText.slice(0, 150)}. Falling back.`);
        const fallback = generateCalibratedFallbackAQI(lat, lng);
        if (locationName) fallback.locationName = locationName;
        globalCache.set(cacheKey, fallback, 300 * 1000); // 5 min fallback cache
        return fallback;
      }

      const raw = (await response.json()) as GoogleAirQualityResponse;
      
      // Extract UAQI index or first index
      const uaqiIndex = raw.indexes?.find(i => i.code?.toLowerCase() === 'uaqi') || raw.indexes?.[0];
      const aqiValue = uaqiIndex?.aqi ?? 45;
      const dominant = uaqiIndex?.dominantPollutant || 'pm25';
      const category = getAQICategory(aqiValue);
      const meta = getAQIMeta(aqiValue);

      const pollutants: PollutantDetail[] = (raw.pollutants || []).map(p => ({
        code: p.code || 'unknown',
        displayName: p.displayName || p.code?.toUpperCase() || 'Pollutant',
        fullName: p.fullName || p.displayName || 'Air pollutant',
        concentration: p.concentration?.value ?? 0,
        units: p.concentration?.units || 'MICROGRAMS_PER_CUBIC_METER',
        sources: p.additionalInfo?.sources,
        healthEffects: p.additionalInfo?.effects
      }));

      const result: AirQualityData = {
        aqi: aqiValue,
        category,
        categoryDisplayName: meta.displayName,
        dominantPollutant: dominant,
        pollutants: pollutants.length > 0 ? pollutants : generateCalibratedFallbackAQI(lat, lng).pollutants,
        healthRecommendations: {
          generalPopulation: raw.healthRecommendations?.generalPopulation || meta.healthImplications,
          elderly: raw.healthRecommendations?.elderly || 'Reduce heavy exertion.',
          lungDiseasePopulation: raw.healthRecommendations?.lungDiseasePopulation || 'Keep rescue inhaler ready.',
          heartDiseasePopulation: raw.healthRecommendations?.heartDiseasePopulation || 'Avoid strenuous activity.',
          athletes: raw.healthRecommendations?.athletes || 'Consider indoor alternatives if sensitive.',
          pregnantWomen: raw.healthRecommendations?.pregnantWomen || 'Limit extended exposure.',
          children: raw.healthRecommendations?.children || 'Limit outdoor activities during peak hours.'
        },
        locationName: locationName || `Coordinates (${lat.toFixed(2)}, ${lng.toFixed(2)})`,
        latitude: lat,
        longitude: lng,
        dateTime: raw.dateTime || new Date().toISOString(),
        source: 'GOOGLE_AIR_QUALITY_API_LIVE',
        isDemoData: false
      };

      globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
      return result;
    } catch (err) {
      console.error('[GoogleAirQuality] Request failed. Providing fallback.', err instanceof Error ? err.message : err);
      const fallback = generateCalibratedFallbackAQI(lat, lng);
      if (locationName) fallback.locationName = locationName;
      return fallback;
    }
  }

  public static async getForecast(
    lat: number,
    lng: number,
    locationName?: string
  ): Promise<ForecastResponse> {
    const cacheKey = CacheService.formatCoordKey(lat, lng, 'aqi_forecast');
    const cached = globalCache.get<ForecastResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    if (!config.hasGoogleMapsKey) {
      const fallback = generateCalibratedFallbackForecast(lat, lng);
      if (locationName) fallback.locationName = locationName;
      globalCache.set(cacheKey, fallback, config.cacheTtlSeconds * 1000);
      return fallback;
    }

    try {
      const url = `${this.FORECAST_API_URL}?key=${encodeURIComponent(config.googleMapsApiKey)}`;
      const requestPayload = {
        location: {
          latitude: lat,
          longitude: lng
        },
        dateTime: new Date().toISOString(),
        extraComputations: ['DOMINANT_POLLUTANT_CONCENTRATION'],
        uaqiColorPalette: 'RED_GREEN'
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestPayload)
      });

      if (!response.ok) {
        console.warn(`[GoogleAirQuality Forecast] Status ${response.status}. Using calibrated forecast.`);
        const fallback = generateCalibratedFallbackForecast(lat, lng);
        if (locationName) fallback.locationName = locationName;
        globalCache.set(cacheKey, fallback, 300 * 1000);
        return fallback;
      }

      const raw = (await response.json()) as GoogleForecastResponse;
      const hourlyForecasts = raw.hourlyForecasts || [];

      const hourly: HourlyForecastItem[] = hourlyForecasts.slice(0, 24).map(h => {
        const uaqi = h.indexes?.find(i => i.code?.toLowerCase() === 'uaqi') || h.indexes?.[0];
        const aqi = uaqi?.aqi ?? 50;
        const cat = getAQICategory(aqi);
        const meta = getAQIMeta(aqi);
        const date = h.dateTime ? new Date(h.dateTime) : new Date();

        return {
          dateTime: h.dateTime || date.toISOString(),
          hour: date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
          aqi,
          category: cat,
          categoryDisplayName: meta.displayName,
          dominantPollutant: uaqi?.dominantPollutant || 'pm25'
        };
      });

      const result: ForecastResponse = {
        locationName: locationName || `Coordinates (${lat.toFixed(2)}, ${lng.toFixed(2)})`,
        latitude: lat,
        longitude: lng,
        hourly: hourly.length > 0 ? hourly : generateCalibratedFallbackForecast(lat, lng).hourly,
        source: 'GOOGLE_AIR_QUALITY_API_LIVE',
        isDemoData: false,
        generatedAt: new Date().toISOString()
      };

      globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
      return result;
    } catch (err) {
      console.error('[GoogleAirQuality Forecast] Error, using fallback.', err instanceof Error ? err.message : err);
      const fallback = generateCalibratedFallbackForecast(lat, lng);
      if (locationName) fallback.locationName = locationName;
      return fallback;
    }
  }
}
