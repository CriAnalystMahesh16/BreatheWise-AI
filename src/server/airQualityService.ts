import type {
  AirQualityForecast,
  AirQualityHistory,
  AirQualitySnapshot,
  HeatmapType,
  HourlyForecastPoint,
} from '../shared/types.ts';
import { TtlCache } from './cache.ts';
import { createGeocodingService } from './geocodingService.ts';
import {
  parseGoogleAqForecastResponse,
  parseGoogleAqHistoryResponse,
  parseGoogleAqLookupResponse,
} from './googleApiSchemas.ts';
import {
  buildMapsHeaders,
  fetchWithTimeout,
  formatCoordCacheKey,
  readMapsErrorResponse,
  resolveServerMapsApiKey,
} from './mapsApiUtils.ts';
import { summarizeErrorForLog } from './security.ts';
import {
  buildSampleCurrentSnapshot,
  buildSampleForecast,
  buildSampleHistory,
} from './sampleBaseline.ts';

export interface AirQualityServiceDeps {
  getApiKey?: () => string | undefined;
  fetchImpl?: typeof fetch;
}

/**
 * Creates the server-side Google Maps Platform Air Quality, Geocoding, and Heatmap service.
 */
export function createAirQualityService(deps: AirQualityServiceDeps = {}) {
  const getApiKey = deps.getApiKey ?? resolveServerMapsApiKey;
  const fetchFn = deps.fetchImpl ?? fetch;
  const geocoding = createGeocodingService({ getApiKey, fetchImpl: fetchFn });

  const currentCache = new TtlCache<AirQualitySnapshot>({
    maxEntries: 200,
    defaultTtlMs: 10 * 60_000,
  });
  const forecastCache = new TtlCache<AirQualityForecast>({
    maxEntries: 150,
    defaultTtlMs: 30 * 60_000,
  });
  const historyCache = new TtlCache<AirQualityHistory>({
    maxEntries: 150,
    defaultTtlMs: 60 * 60_000,
  });
  const tileCache = new TtlCache<Buffer>({
    maxEntries: 400,
    defaultTtlMs: 15 * 60_000,
  });

  async function getCurrentAirQuality(
    latitude: number,
    longitude: number,
    label?: string,
  ): Promise<{ data: AirQualitySnapshot; quotaExceeded: boolean; cacheHit: boolean }> {
    const key = `${formatCoordCacheKey(latitude, longitude)}:${label ?? ''}`;
    const cached = currentCache.get(key);
    if (cached) {
      return { data: cached, quotaExceeded: false, cacheHit: true };
    }

    const apiKey = getApiKey();
    if (!apiKey) {
      const sample = buildSampleCurrentSnapshot(
        latitude,
        longitude,
        label,
        'Server Maps API key is not configured; displaying labeled sample baseline.',
      );
      return { data: sample, quotaExceeded: false, cacheHit: false };
    }

    try {
      const response = await fetchWithTimeout(
        fetchFn,
        'https://airquality.googleapis.com/v1/currentConditions:lookup',
        {
          method: 'POST',
          headers: buildMapsHeaders(apiKey, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            universalAqi: true,
            location: { latitude, longitude },
            extraComputations: [
              'HEALTH_RECOMMENDATIONS',
              'DOMINANT_POLLUTANT_CONCENTRATION',
              'POLLUTANT_CONCENTRATION',
              'LOCAL_AQI',
              'POLLUTANT_ADDITIONAL_INFO',
            ],
            languageCode: 'en',
          }),
        },
      );

      if (!response.ok) {
        const { status, quotaExceeded, apiDetail } = await readMapsErrorResponse(response);
        const reason = quotaExceeded
          ? 'Google Maps Platform Air Quality quota exceeded (HTTP 429); displaying labeled sample baseline.'
          : `Google Air Quality API returned status ${status}${apiDetail}; displaying labeled sample baseline.`;
        console.info(
          `[airQualityService] currentConditions using sample_baseline (HTTP ${status}${apiDetail})`,
        );
        const sample = buildSampleCurrentSnapshot(latitude, longitude, label, reason);
        return { data: sample, quotaExceeded, cacheHit: false };
      }

      const payload = parseGoogleAqLookupResponse(await response.json());
      if (!payload) {
        const sample = buildSampleCurrentSnapshot(
          latitude,
          longitude,
          label,
          'Google Air Quality API returned an unexpected response format; displaying labeled sample baseline.',
        );
        return { data: sample, quotaExceeded: false, cacheHit: false };
      }
      const nowIso = new Date().toISOString();
      const resolvedLabel =
        label || `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`;

      const snapshot: AirQualitySnapshot = {
        location: {
          latitude,
          longitude,
          label: resolvedLabel,
          formattedAddress: resolvedLabel,
        },
        dateTime: payload.dateTime || nowIso,
        fetchedAt: nowIso,
        regionCode: payload.regionCode || 'global',
        indexes: Array.isArray(payload.indexes) ? payload.indexes : [],
        pollutants: Array.isArray(payload.pollutants) ? payload.pollutants : [],
        healthRecommendations: payload.healthRecommendations ?? {},
        dataSource: 'live_google_aq',
        isDemoFallback: false,
      };

      currentCache.set(key, snapshot);
      return { data: snapshot, quotaExceeded: false, cacheHit: false };
    } catch (err) {
      console.error('[airQualityService] currentConditions error:', summarizeErrorForLog(err));
      const sample = buildSampleCurrentSnapshot(
        latitude,
        longitude,
        label,
        'Unable to reach Google Air Quality API; displaying labeled sample baseline.',
      );
      return { data: sample, quotaExceeded: false, cacheHit: false };
    }
  }

  async function getForecast(
    latitude: number,
    longitude: number,
  ): Promise<{ data: AirQualityForecast; quotaExceeded: boolean; cacheHit: boolean }> {
    const key = formatCoordCacheKey(latitude, longitude);
    const cached = forecastCache.get(key);
    if (cached) {
      return { data: cached, quotaExceeded: false, cacheHit: true };
    }

    const apiKey = getApiKey();
    if (!apiKey) {
      const sample = buildSampleForecast(
        latitude,
        longitude,
        'Server Maps API key is not configured; displaying labeled sample forecast.',
      );
      return { data: sample, quotaExceeded: false, cacheHit: false };
    }

    try {
      const startTime = new Date(Date.now() + 60 * 60_000).toISOString();
      const endTime = new Date(Date.now() + 95 * 60 * 60_000).toISOString();

      const allHours: HourlyForecastPoint[] = [];
      let pageToken: string | undefined;
      let regionCode = 'global';
      let pagesFetched = 0;

      do {
        const response = await fetchWithTimeout(
          fetchFn,
          'https://airquality.googleapis.com/v1/forecast:lookup',
          {
            method: 'POST',
            headers: buildMapsHeaders(apiKey, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              universalAqi: true,
              pageSize: 48,
              ...(pageToken ? { pageToken } : {}),
              location: { latitude, longitude },
              period: { startTime, endTime },
              extraComputations: ['LOCAL_AQI', 'DOMINANT_POLLUTANT_CONCENTRATION'],
              languageCode: 'en',
            }),
          },
        );

        if (!response.ok) {
          const { status, quotaExceeded, apiDetail } = await readMapsErrorResponse(response);
          console.info(
            `[airQualityService] forecast using sample_baseline (HTTP ${status}${apiDetail})`,
          );
          const sample = buildSampleForecast(
            latitude,
            longitude,
            quotaExceeded
              ? 'Google Air Quality forecast quota exceeded; displaying labeled sample forecast.'
              : `Google Air Quality forecast unavailable (${status}${apiDetail}); displaying labeled sample forecast.`,
          );
          return { data: sample, quotaExceeded, cacheHit: false };
        }

        const payload = parseGoogleAqForecastResponse(await response.json());
        if (!payload) {
          const sample = buildSampleForecast(
            latitude,
            longitude,
            'Google Air Quality forecast returned an unexpected response format; displaying labeled sample forecast.',
          );
          return { data: sample, quotaExceeded: false, cacheHit: false };
        }
        regionCode = payload.regionCode || regionCode;
        if (Array.isArray(payload.hourlyForecasts)) {
          allHours.push(...payload.hourlyForecasts);
        }
        pageToken = payload.nextPageToken;
        pagesFetched += 1;
      } while (pageToken && pagesFetched < 2);

      const result: AirQualityForecast = {
        location: { latitude, longitude },
        regionCode,
        fetchedAt: new Date().toISOString(),
        hourlyForecasts: allHours,
        dataSource: 'live_google_aq',
        isDemoFallback: false,
      };
      forecastCache.set(key, result);
      return { data: result, quotaExceeded: false, cacheHit: false };
    } catch (err) {
      console.error('[airQualityService] forecast error:', summarizeErrorForLog(err));
      const sample = buildSampleForecast(
        latitude,
        longitude,
        'Unable to reach Google Air Quality forecast service; displaying labeled sample forecast.',
      );
      return { data: sample, quotaExceeded: false, cacheHit: false };
    }
  }

  async function getHistory(
    latitude: number,
    longitude: number,
  ): Promise<{ data: AirQualityHistory; quotaExceeded: boolean; cacheHit: boolean }> {
    const key = formatCoordCacheKey(latitude, longitude);
    const cached = historyCache.get(key);
    if (cached) {
      return { data: cached, quotaExceeded: false, cacheHit: true };
    }

    const apiKey = getApiKey();
    if (!apiKey) {
      return {
        data: buildSampleHistory(
          latitude,
          longitude,
          'Server Maps API key is not configured; displaying labeled sample history.',
        ),
        quotaExceeded: false,
        cacheHit: false,
      };
    }

    try {
      const response = await fetchWithTimeout(
        fetchFn,
        'https://airquality.googleapis.com/v1/history:lookup',
        {
          method: 'POST',
          headers: buildMapsHeaders(apiKey, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            hours: 24,
            pageSize: 24,
            universalAqi: true,
            location: { latitude, longitude },
            extraComputations: ['LOCAL_AQI'],
            languageCode: 'en',
          }),
        },
      );

      if (!response.ok) {
        const { status, quotaExceeded, apiDetail } = await readMapsErrorResponse(response);
        return {
          data: buildSampleHistory(
            latitude,
            longitude,
            quotaExceeded
              ? 'Google Air Quality history quota exceeded; displaying labeled sample history.'
              : `Google Air Quality history unavailable (${status}${apiDetail}); displaying labeled sample history.`,
          ),
          quotaExceeded,
          cacheHit: false,
        };
      }

      const payload = parseGoogleAqHistoryResponse(await response.json());
      if (!payload) {
        return {
          data: buildSampleHistory(
            latitude,
            longitude,
            'Google Air Quality history returned an unexpected response format; displaying labeled sample history.',
          ),
          quotaExceeded: false,
          cacheHit: false,
        };
      }
      const result: AirQualityHistory = {
        location: { latitude, longitude },
        regionCode: payload.regionCode || 'global',
        fetchedAt: new Date().toISOString(),
        hoursInfo: Array.isArray(payload.hoursInfo) ? [...payload.hoursInfo].reverse() : [],
        dataSource: 'live_google_aq',
        isDemoFallback: false,
      };
      historyCache.set(key, result);
      return { data: result, quotaExceeded: false, cacheHit: false };
    } catch (err) {
      console.error('[airQualityService] history error:', summarizeErrorForLog(err));
      return {
        data: buildSampleHistory(
          latitude,
          longitude,
          'Unable to reach Google Air Quality history endpoint; displaying labeled sample history.',
        ),
        quotaExceeded: false,
        cacheHit: false,
      };
    }
  }

  async function fetchHeatmapTile(
    mapType: HeatmapType,
    z: number,
    x: number,
    y: number,
  ): Promise<{ buffer: Buffer | null; status: number; quotaExceeded: boolean }> {
    const maxCoord = 1 << z;
    if (x < 0 || x >= maxCoord || y < 0 || y >= maxCoord) {
      return { buffer: null, status: 400, quotaExceeded: false };
    }

    const cacheKey = `${mapType}:${z}:${x}:${y}`;
    const cached = tileCache.get(cacheKey);
    if (cached) {
      return { buffer: cached, status: 200, quotaExceeded: false };
    }

    const apiKey = getApiKey();
    if (!apiKey) {
      return { buffer: null, status: 503, quotaExceeded: false };
    }

    try {
      const url = `https://airquality.googleapis.com/v1/mapTypes/${mapType}/heatmapTiles/${z}/${x}/${y}`;
      const response = await fetchWithTimeout(fetchFn, url, {
        method: 'GET',
        headers: buildMapsHeaders(apiKey),
      });

      if (!response.ok) {
        const { status, quotaExceeded } = await readMapsErrorResponse(response);
        return {
          buffer: null,
          status,
          quotaExceeded,
        };
      }

      const arr = await response.arrayBuffer();
      const buffer = Buffer.from(arr);
      tileCache.set(cacheKey, buffer);
      return { buffer, status: 200, quotaExceeded: false };
    } catch (err) {
      console.error('[airQualityService] heatmapTile error:', summarizeErrorForLog(err));
      return { buffer: null, status: 502, quotaExceeded: false };
    }
  }

  return {
    getCurrentAirQuality,
    getForecast,
    getHistory,
    geocodeAddress: geocoding.geocodeAddress,
    reverseGeocode: geocoding.reverseGeocode,
    fetchHeatmapTile,
    getCacheStats: () => ({
      currentEntries: currentCache.size(),
      forecastEntries: forecastCache.size(),
      historyEntries: historyCache.size(),
      geocodeEntries: geocoding.getCacheSize(),
      tileEntries: tileCache.size(),
    }),
  };
}
