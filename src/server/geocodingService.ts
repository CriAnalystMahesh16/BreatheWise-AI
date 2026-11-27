import type { GeocodeLocationResult } from '../shared/types.ts';
import { TtlCache } from './cache.ts';
import { parseGoogleGeocodeResponse } from './googleApiSchemas.ts';
import {
  buildMapsHeaders,
  fetchWithTimeout,
  formatCoordCacheKey,
  readMapsErrorResponse,
  resolveServerMapsApiKey,
} from './mapsApiUtils.ts';
import { matchPresetGeocode } from './sampleBaseline.ts';
import { summarizeErrorForLog } from './security.ts';

export interface GeocodingServiceDeps {
  getApiKey?: () => string | undefined;
  fetchImpl?: typeof fetch;
}

/**
 * Creates the server-side Google Maps Platform Geocoding service (forward & reverse)
 * with 24-hour TTL caching and transparent preset fallback.
 */
export function createGeocodingService(deps: GeocodingServiceDeps = {}) {
  const getApiKey = deps.getApiKey ?? resolveServerMapsApiKey;
  const fetchFn = deps.fetchImpl ?? fetch;

  const geocodeCache = new TtlCache<GeocodeLocationResult>({
    maxEntries: 300,
    defaultTtlMs: 24 * 60 * 60_000,
  });

  async function geocodeAddress(query: string): Promise<{
    result: GeocodeLocationResult | null;
    quotaExceeded: boolean;
  }> {
    const cacheKey = `fwd:${query.toLowerCase()}`;
    const cached = geocodeCache.get(cacheKey);
    if (cached) {
      return { result: cached, quotaExceeded: false };
    }

    const apiKey = getApiKey();
    if (!apiKey) {
      return { result: matchPresetGeocode(query), quotaExceeded: false };
    }

    try {
      const encoded = encodeURIComponent(query);
      const url = `https://geocode.googleapis.com/v4/geocode/address/${encoded}?languageCode=en`;
      const response = await fetchWithTimeout(fetchFn, url, {
        method: 'GET',
        headers: buildMapsHeaders(apiKey, {
          'Content-Type': 'application/json',
          'X-Goog-FieldMask': 'results.placeId,results.location,results.formattedAddress',
        }),
      });

      if (!response.ok) {
        const { errorText, quotaExceeded } = await readMapsErrorResponse(response);
        console.info(
          `[geocodingService] geocode using preset_fallback (${summarizeErrorForLog(errorText)})`,
        );
        return { result: matchPresetGeocode(query), quotaExceeded };
      }

      const payload = parseGoogleGeocodeResponse(await response.json());
      const first = payload?.results?.[0];
      if (
        !first?.location ||
        first.location.latitude === undefined ||
        first.location.longitude === undefined
      ) {
        return { result: matchPresetGeocode(query), quotaExceeded: false };
      }

      const formattedAddress = first.formattedAddress || query;
      const shortLabel =
        formattedAddress.split(',').slice(0, 2).join(',').trim() || formattedAddress;
      const resolved: GeocodeLocationResult = {
        placeId: first.placeId,
        formattedAddress,
        label: shortLabel,
        latitude: first.location.latitude,
        longitude: first.location.longitude,
        dataSource: 'live_google_geocoding',
      };
      geocodeCache.set(cacheKey, resolved);
      return { result: resolved, quotaExceeded: false };
    } catch (err) {
      console.error('[geocodingService] geocode error:', summarizeErrorForLog(err));
      return { result: matchPresetGeocode(query), quotaExceeded: false };
    }
  }

  async function reverseGeocode(
    latitude: number,
    longitude: number,
  ): Promise<{ result: GeocodeLocationResult; quotaExceeded: boolean }> {
    const cacheKey = `rev:${formatCoordCacheKey(latitude, longitude)}`;
    const cached = geocodeCache.get(cacheKey);
    if (cached) {
      return { result: cached, quotaExceeded: false };
    }

    const fallback: GeocodeLocationResult = {
      formattedAddress: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
      label: `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`,
      latitude,
      longitude,
      dataSource: 'preset_fallback',
    };

    const apiKey = getApiKey();
    if (!apiKey) {
      return { result: fallback, quotaExceeded: false };
    }

    try {
      const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
      url.searchParams.append('location.latitude', String(latitude));
      url.searchParams.append('location.longitude', String(longitude));
      url.searchParams.append('languageCode', 'en');

      const response = await fetchWithTimeout(fetchFn, url.toString(), {
        method: 'GET',
        headers: buildMapsHeaders(apiKey, {
          'Content-Type': 'application/json',
          'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.location',
        }),
      });

      if (!response.ok) {
        const { quotaExceeded } = await readMapsErrorResponse(response);
        return {
          result: fallback,
          quotaExceeded,
        };
      }

      const payload = parseGoogleGeocodeResponse(await response.json());
      const first = payload?.results?.[0];
      if (!first?.formattedAddress) {
        return { result: fallback, quotaExceeded: false };
      }

      const parts = first.formattedAddress.split(',').map((s) => s.trim());
      const label =
        parts.length >= 2 ? parts.slice(-3, -1).join(', ') : first.formattedAddress;
      const resolved: GeocodeLocationResult = {
        placeId: first.placeId,
        formattedAddress: first.formattedAddress,
        label: label || first.formattedAddress,
        latitude,
        longitude,
        dataSource: 'live_google_geocoding',
      };
      geocodeCache.set(cacheKey, resolved);
      return { result: resolved, quotaExceeded: false };
    } catch (err) {
      console.error('[geocodingService] reverseGeocode error:', summarizeErrorForLog(err));
      return { result: fallback, quotaExceeded: false };
    }
  }

  return {
    geocodeAddress,
    reverseGeocode,
    getCacheSize: () => geocodeCache.size(),
  };
}
