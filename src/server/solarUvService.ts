import type { SolarUvTelemetry } from '../shared/types.ts';
import { TtlCache } from './cache.ts';
import {
  parseSolarBuildingInsightsResponse,
  parseWeatherCurrentConditionsResponse,
} from './googleApiSchemas.ts';
import {
  buildMapsHeaders,
  fetchWithTimeout,
  formatCoordCacheKey,
  readMapsErrorResponse,
  resolveServerMapsApiKey,
} from './mapsApiUtils.ts';
import { buildSampleSolarUv } from './sampleBaseline.ts';
import { summarizeErrorForLog } from './security.ts';

export interface SolarUvServiceDeps {
  getApiKey?: () => string | undefined;
  fetchImpl?: typeof fetch;
}

type CachedSolarSlice = Pick<
  SolarUvTelemetry,
  | 'solarDataSource'
  | 'solarIsDemoFallback'
  | 'solarFallbackReason'
  | 'maxSunshineHoursPerYear'
  | 'medianSunshineHoursPerYear'
  | 'carbonOffsetKgPerMwh'
  | 'roofAreaMeters2'
  | 'imageryQuality'
  | 'imageryDate'
>;

type CachedUvSlice = Pick<
  SolarUvTelemetry,
  | 'uvIndex'
  | 'isDaytime'
  | 'cloudCoverPercent'
  | 'temperatureC'
  | 'relativeHumidityPercent'
  | 'weatherSummary'
  | 'uvDataSource'
  | 'uvIsDemoFallback'
  | 'uvFallbackReason'
>;

function formatImageryDate(d?: {
  year?: number;
  month?: number;
  day?: number;
}): string | undefined {
  if (!d?.year || !d.month || !d.day) return undefined;
  return `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
}

function buildSolarFallbackSlice(
  sample: SolarUvTelemetry,
  reason: string,
): CachedSolarSlice {
  return {
    solarDataSource: 'sample_baseline',
    solarIsDemoFallback: true,
    solarFallbackReason: reason,
    maxSunshineHoursPerYear: sample.maxSunshineHoursPerYear,
    medianSunshineHoursPerYear: sample.medianSunshineHoursPerYear,
    carbonOffsetKgPerMwh: sample.carbonOffsetKgPerMwh,
    imageryQuality: sample.imageryQuality,
  };
}

function buildUvFallbackSlice(
  sample: SolarUvTelemetry,
  reason: string,
): CachedUvSlice {
  return {
    uvIndex: sample.uvIndex,
    isDaytime: sample.isDaytime,
    cloudCoverPercent: sample.cloudCoverPercent,
    weatherSummary: sample.weatherSummary,
    uvDataSource: 'sample_baseline',
    uvIsDemoFallback: true,
    uvFallbackReason: reason,
  };
}

function buildSolarFailureReason(
  status: number,
  apiDetail: string,
  quotaExceeded: boolean,
): string {
  if (status === 404) {
    return 'No mapped building roof within 50 m for Solar API buildingInsights; displaying sample solar baseline.';
  }
  if (quotaExceeded) {
    return 'Google Maps Platform Solar API quota exceeded; displaying sample solar baseline.';
  }
  return `Google Solar API returned status ${status}${apiDetail}; displaying sample solar baseline.`;
}

function buildUvFailureReason(
  status: number,
  apiDetail: string,
  quotaExceeded: boolean,
): string {
  if (quotaExceeded) {
    return 'Google Maps Platform Weather UV quota exceeded; displaying labeled sample UV estimate.';
  }
  return `Google Weather API returned status ${status}${apiDetail}; displaying labeled sample UV estimate.`;
}

/**
 * Creates the server-side Solar API & Weather UV telemetry service with bounded TTL caching.
 */
export function createSolarUvService(deps: SolarUvServiceDeps = {}) {
  const getApiKey = deps.getApiKey ?? resolveServerMapsApiKey;
  const fetchFn = deps.fetchImpl ?? fetch;

  const solarCache = new TtlCache<CachedSolarSlice>({
    maxEntries: 200,
    defaultTtlMs: 6 * 60 * 60_000,
  });
  const uvCache = new TtlCache<CachedUvSlice>({
    maxEntries: 200,
    defaultTtlMs: 15 * 60_000,
  });

  async function fetchSolarInsightsSlice(
    latitude: number,
    longitude: number,
    apiKey: string | undefined,
  ): Promise<{ slice: CachedSolarSlice; quotaExceeded: boolean; cacheHit: boolean }> {
    const key = formatCoordCacheKey(latitude, longitude);
    const cached = solarCache.get(key);
    if (cached) {
      return { slice: cached, quotaExceeded: false, cacheHit: true };
    }

    const fallbackSample = buildSampleSolarUv(latitude, longitude);
    if (!apiKey) {
      return {
        slice: buildSolarFallbackSlice(
          fallbackSample,
          'Server Maps API key is not configured; displaying labeled sample solar baseline.',
        ),
        quotaExceeded: false,
        cacheHit: false,
      };
    }

    try {
      const url = new URL('https://solar.googleapis.com/v1/buildingInsights:findClosest');
      url.searchParams.set('location.latitude', latitude.toFixed(5));
      url.searchParams.set('location.longitude', longitude.toFixed(5));
      url.searchParams.set('requiredQuality', 'BASE');

      const response = await fetchWithTimeout(fetchFn, url.toString(), {
        method: 'GET',
        headers: buildMapsHeaders(apiKey),
      });

      if (!response.ok) {
        // Per Solar API guidance, 404 NOT_FOUND indicates no building footprint within ~50m (not quota)
        const { status, apiDetail, quotaExceeded } = await readMapsErrorResponse(
          response,
          { ignoreQuotaOnNotFound: true },
        );
        return {
          slice: buildSolarFallbackSlice(
            fallbackSample,
            buildSolarFailureReason(status, apiDetail, quotaExceeded),
          ),
          quotaExceeded,
          cacheHit: false,
        };
      }

      const payload = parseSolarBuildingInsightsResponse(await response.json());
      if (!payload) {
        return {
          slice: buildSolarFallbackSlice(
            fallbackSample,
            'Google Solar API returned an unexpected response format; displaying labeled sample solar baseline.',
          ),
          quotaExceeded: false,
          cacheHit: false,
        };
      }
      const quantiles = payload.solarPotential?.wholeRoofStats?.sunshineQuantiles ?? [];
      const medianQuantile = quantiles[5];
      const medianSunshine =
        typeof medianQuantile === 'number' ? Math.round(medianQuantile) : undefined;

      const liveSlice: CachedSolarSlice = {
        solarDataSource: 'live_google_solar',
        solarIsDemoFallback: false,
        maxSunshineHoursPerYear:
          payload.solarPotential?.maxSunshineHoursPerYear !== undefined
            ? Math.round(payload.solarPotential.maxSunshineHoursPerYear)
            : undefined,
        medianSunshineHoursPerYear: medianSunshine,
        carbonOffsetKgPerMwh:
          payload.solarPotential?.carbonOffsetFactorKgPerMwh !== undefined
            ? Math.round(payload.solarPotential.carbonOffsetFactorKgPerMwh)
            : undefined,
        roofAreaMeters2:
          payload.solarPotential?.wholeRoofStats?.areaMeters2 !== undefined
            ? Math.round(payload.solarPotential.wholeRoofStats.areaMeters2)
            : undefined,
        imageryQuality: payload.imageryQuality,
        imageryDate: formatImageryDate(payload.imageryDate),
      };

      solarCache.set(key, liveSlice);
      return { slice: liveSlice, quotaExceeded: false, cacheHit: false };
    } catch (err) {
      console.error('[solarUvService] buildingInsights error:', summarizeErrorForLog(err));
      return {
        slice: buildSolarFallbackSlice(
          fallbackSample,
          'Unable to reach Google Solar API; displaying labeled sample solar baseline.',
        ),
        quotaExceeded: false,
        cacheHit: false,
      };
    }
  }

  async function fetchWeatherUvSlice(
    latitude: number,
    longitude: number,
    apiKey: string | undefined,
  ): Promise<{ slice: CachedUvSlice; quotaExceeded: boolean; cacheHit: boolean }> {
    const key = formatCoordCacheKey(latitude, longitude);
    const cached = uvCache.get(key);
    if (cached) {
      return { slice: cached, quotaExceeded: false, cacheHit: true };
    }

    const fallbackSample = buildSampleSolarUv(latitude, longitude);
    if (!apiKey) {
      return {
        slice: buildUvFallbackSlice(
          fallbackSample,
          'Server Maps API key is not configured; displaying labeled sample UV estimate.',
        ),
        quotaExceeded: false,
        cacheHit: false,
      };
    }

    try {
      const url = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
      url.searchParams.set('location.latitude', latitude.toFixed(5));
      url.searchParams.set('location.longitude', longitude.toFixed(5));

      const response = await fetchWithTimeout(fetchFn, url.toString(), {
        method: 'GET',
        headers: buildMapsHeaders(apiKey),
      });

      if (!response.ok) {
        const { status, apiDetail, quotaExceeded } = await readMapsErrorResponse(response);
        return {
          slice: buildUvFallbackSlice(
            fallbackSample,
            buildUvFailureReason(status, apiDetail, quotaExceeded),
          ),
          quotaExceeded,
          cacheHit: false,
        };
      }

      const payload = parseWeatherCurrentConditionsResponse(await response.json());
      if (!payload) {
        return {
          slice: buildUvFallbackSlice(
            fallbackSample,
            'Google Weather API returned an unexpected response format; displaying labeled sample UV estimate.',
          ),
          quotaExceeded: false,
          cacheHit: false,
        };
      }
      const uvValue =
        typeof payload.uvIndex === 'number' && Number.isFinite(payload.uvIndex)
          ? Math.max(0, Math.round(payload.uvIndex))
          : fallbackSample.uvIndex;

      const liveSlice: CachedUvSlice = {
        uvIndex: uvValue,
        isDaytime: payload.isDaytime ?? fallbackSample.isDaytime,
        cloudCoverPercent: payload.cloudCover,
        temperatureC: payload.temperature?.degrees,
        relativeHumidityPercent: payload.relativeHumidity,
        weatherSummary: payload.weatherCondition?.description?.text,
        uvDataSource: 'live_google_weather',
        uvIsDemoFallback: false,
      };

      uvCache.set(key, liveSlice);
      return { slice: liveSlice, quotaExceeded: false, cacheHit: false };
    } catch (err) {
      console.error(
        '[solarUvService] weather currentConditions error:',
        summarizeErrorForLog(err),
      );
      return {
        slice: buildUvFallbackSlice(
          fallbackSample,
          'Unable to reach Google Weather API; displaying labeled sample UV estimate.',
        ),
        quotaExceeded: false,
        cacheHit: false,
      };
    }
  }

  /**
   * Fetches combined Weather UV index and Solar buildingInsights metrics for coordinates.
   */
  async function getSolarUvTelemetry(
    latitude: number,
    longitude: number,
  ): Promise<{ data: SolarUvTelemetry; quotaExceeded: boolean; cacheHit: boolean }> {
    const apiKey = getApiKey();
    const [solarRes, uvRes] = await Promise.all([
      fetchSolarInsightsSlice(latitude, longitude, apiKey),
      fetchWeatherUvSlice(latitude, longitude, apiKey),
    ]);

    return {
      data: {
        location: { latitude, longitude },
        fetchedAt: new Date().toISOString(),
        ...uvRes.slice,
        ...solarRes.slice,
      },
      quotaExceeded: solarRes.quotaExceeded || uvRes.quotaExceeded,
      cacheHit: solarRes.cacheHit && uvRes.cacheHit,
    };
  }

  return {
    getSolarUvTelemetry,
    getCacheStats: () => ({
      solarEntries: solarCache.size(),
      uvEntries: uvCache.size(),
    }),
  };
}
