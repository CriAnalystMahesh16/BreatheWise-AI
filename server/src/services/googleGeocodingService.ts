import { config } from '../config/environment.js';
import { GeocodeResult } from '../types/index.js';
import { globalCache } from './cacheService.js';
import { findClosestCity } from './fallbackData.js';
import { INDIAN_PIN_PREFIX_MAP, CITY_DATABASE } from '../data/indianLocations.js';

interface GoogleGeocodeApiResponse {
  results?: Array<{
    formatted_address?: string;
    address_components?: Array<{
      long_name: string;
      short_name: string;
      types: string[];
    }>;
    geometry?: {
      location?: {
        lat: number;
        lng: number;
      };
    };
  }>;
  status?: string;
}

interface NominatimResult {
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    county?: string;
    state_district?: string;
    state?: string;
    postcode?: string;
    country?: string;
  };
}

export class GoogleGeocodingService {
  private static readonly GEOCODE_API_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
  private static readonly NOMINATIM_API_URL = 'https://nominatim.openstreetmap.org/search';

  public static async searchAddress(query: string): Promise<GeocodeResult> {
    const trimmed = query.trim().toLowerCase();
    const cacheKey = `geo_search:${trimmed}`;
    const cached = globalCache.get<GeocodeResult>(cacheKey);
    if (cached) return cached;

    // 1. PIN CODE RESOLUTION (Indian 6-digit PIN code)
    const pinMatch = query.match(/\b([1-9][0-9]{5})\b/);
    if (pinMatch && pinMatch[1]) {
      const pin = pinMatch[1];
      const pinResult = await this.resolveIndianPinCode(pin);
      if (pinResult) {
        globalCache.set(cacheKey, pinResult, config.cacheTtlSeconds * 1000);
        return pinResult;
      }
    }

    // 2. OFFLINE INDEX EXACT OR FUZZY MATCH
    for (const [key, val] of Object.entries(CITY_DATABASE)) {
      if (trimmed === key || trimmed.startsWith(key + ' ') || trimmed.includes(key)) {
        globalCache.set(cacheKey, val, config.cacheTtlSeconds * 1000);
        return val;
      }
    }

    // 3. GOOGLE MAPS GEOCODING API (if key is configured)
    if (config.hasGoogleMapsKey) {
      try {
        const url = `${this.GEOCODE_API_URL}?address=${encodeURIComponent(query)}&key=${encodeURIComponent(config.googleMapsApiKey)}`;
        const res = await fetch(url);
        const data = (await res.json()) as GoogleGeocodeApiResponse;

        if (data.status === 'OK' && data.results && data.results.length > 0) {
          const first = data.results[0]!;
          const cityComp = first.address_components?.find(c =>
            c.types.includes('locality') || c.types.includes('administrative_area_level_2') || c.types.includes('administrative_area_level_1')
          );
          const countryComp = first.address_components?.find(c => c.types.includes('country'));

          const result: GeocodeResult = {
            formattedAddress: first.formatted_address || query,
            city: cityComp?.long_name || query,
            country: countryComp?.long_name || '',
            latitude: first.geometry?.location?.lat || 28.6139,
            longitude: first.geometry?.location?.lng || 77.2090,
            source: 'GOOGLE_GEOCODING_LIVE'
          };

          globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
          return result;
        }
      } catch (err) {
        console.warn('[GoogleGeocoding] Google geocoding API error, trying open geocoders.', err);
      }
    }

    // 4. OPENSTREETMAP NOMINATIM LIVE RESOLVER (Worldwide & India with full PIN and locality resolution)
    try {
      const nomUrl = `${this.NOMINATIM_API_URL}?q=${encodeURIComponent(query)}&format=json&addressdetails=1&limit=1`;
      const nomRes = await fetch(nomUrl, {
        headers: {
          'User-Agent': 'BreatheWise-AI/1.0 (AirQualityDecisionSupport)'
        }
      });

      if (nomRes.ok) {
        const nomData = (await nomRes.json()) as NominatimResult[];
        if (nomData && nomData.length > 0) {
          const item = nomData[0]!;
          const cityName = item.address?.city || item.address?.town || item.address?.county || item.address?.state_district || item.address?.suburb || query;
          const countryName = item.address?.country || 'India';

          const result: GeocodeResult = {
            formattedAddress: item.display_name,
            city: cityName,
            country: countryName,
            latitude: parseFloat(item.lat),
            longitude: parseFloat(item.lon),
            source: 'GOOGLE_GEOCODING_LIVE'
          };

          globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
          return result;
        }
      }
    } catch (err) {
      console.warn('[GoogleGeocoding] Nominatim resolution error:', err);
    }

    // 5. SMART REGIONAL FALLBACK: If query mentions Indian keywords or looks Indian, default to Pune or Delhi (NOT SF)
    const isIndianQuery = /india|pune|delhi|mumbai|nagar|road|street|sector|colony|pur|bad|patil|gali|bazaar|chowk|rasta/i.test(query);
    const fallbackLocation = isIndianQuery ? CITY_DATABASE['pune']! : CITY_DATABASE['new delhi']!;
    
    const fallback: GeocodeResult = {
      ...fallbackLocation,
      formattedAddress: `${query}, India (Locality Estimate)`,
      city: query.split(',')[0] || query
    };

    globalCache.set(cacheKey, fallback, config.cacheTtlSeconds * 1000);
    return fallback;
  }

  public static async reverseGeocode(lat: number, lng: number): Promise<GeocodeResult> {
    const cacheKey = `geo_rev:${lat.toFixed(2)},${lng.toFixed(2)}`;
    const cached = globalCache.get<GeocodeResult>(cacheKey);
    if (cached) return cached;

    if (config.hasGoogleMapsKey) {
      try {
        const url = `${this.GEOCODE_API_URL}?latlng=${lat},${lng}&key=${encodeURIComponent(config.googleMapsApiKey)}`;
        const res = await fetch(url);
        const data = (await res.json()) as GoogleGeocodeApiResponse;

        if (data.status === 'OK' && data.results && data.results.length > 0) {
          const first = data.results[0]!;
          const cityComp = first.address_components?.find(c =>
            c.types.includes('locality') || c.types.includes('sublocality') || c.types.includes('administrative_area_level_2')
          );
          const countryComp = first.address_components?.find(c => c.types.includes('country'));

          const result: GeocodeResult = {
            formattedAddress: first.formatted_address || `Coordinates (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
            city: cityComp?.long_name || 'Local Area',
            country: countryComp?.long_name || '',
            latitude: lat,
            longitude: lng,
            source: 'GOOGLE_GEOCODING_LIVE'
          };

          globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
          return result;
        }
      } catch (err) {
        console.warn('[GoogleGeocoding] Reverse geocode error:', err);
      }
    }

    // Free OpenStreetMap reverse lookup
    try {
      const revUrl = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`;
      const res = await fetch(revUrl, {
        headers: {
          'User-Agent': 'BreatheWise-AI/1.0 (AirQualityDecisionSupport)'
        }
      });
      if (res.ok) {
        const data = (await res.json()) as { display_name?: string; address?: { city?: string; town?: string; village?: string; state?: string } };
        if (data && data.display_name) {
          const cityName = data.address?.city || data.address?.town || data.address?.village || 'Local Area';
          const result: GeocodeResult = {
            formattedAddress: data.display_name,
            city: cityName,
            country: 'India',
            latitude: lat,
            longitude: lng,
            source: 'GOOGLE_GEOCODING_LIVE'
          };
          globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
          return result;
        }
      }
    } catch {
      // Ignored
    }

    const closest = findClosestCity(lat, lng);
    const result: GeocodeResult = {
      formattedAddress: closest.name,
      city: closest.name.split(',')[0] || closest.name,
      country: closest.name.includes('India') ? 'India' : '',
      latitude: lat,
      longitude: lng,
      source: 'OFFLINE_GEO_INDEX'
    };
    globalCache.set(cacheKey, result, config.cacheTtlSeconds * 1000);
    return result;
  }

  private static async resolveIndianPinCode(pincode: string): Promise<GeocodeResult | null> {
    // 1. Try Live OpenStreetMap query for exact PIN code
    try {
      const nomUrl = `${this.NOMINATIM_API_URL}?postalcode=${pincode}&country=India&format=json&addressdetails=1&limit=1`;
      const res = await fetch(nomUrl, {
        headers: { 'User-Agent': 'BreatheWise-AI/1.0' }
      });
      if (res.ok) {
        const list = (await res.json()) as NominatimResult[];
        if (list && list.length > 0) {
          const item = list[0]!;
          const city = item.address?.city || item.address?.town || item.address?.county || item.address?.state_district || `PIN ${pincode}`;
          return {
            formattedAddress: `${city}, ${item.address?.state || ''} ${pincode}, India`,
            city: city,
            country: 'India',
            latitude: parseFloat(item.lat),
            longitude: parseFloat(item.lon),
            source: 'GOOGLE_GEOCODING_LIVE'
          };
        }
      }
    } catch (err) {
      console.warn(`[GoogleGeocoding] Live PIN lookup error for ${pincode}:`, err);
    }

    // 2. High-Accuracy Postal Prefix Resolution (2-digit circle prefix)
    const prefix = pincode.slice(0, 2);
    const circleInfo = INDIAN_PIN_PREFIX_MAP[prefix];
    if (circleInfo) {
      return {
        formattedAddress: `PIN Code ${pincode}, ${circleInfo.city}, ${circleInfo.state}, India`,
        city: circleInfo.city,
        country: 'India',
        latitude: circleInfo.lat,
        longitude: circleInfo.lng,
        source: 'OFFLINE_GEO_INDEX'
      };
    }

    return null;
  }
}
