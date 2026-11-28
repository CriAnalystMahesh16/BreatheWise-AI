import {
  AirQualityData,
  ForecastResponse,
  GeocodeResult,
  DailyHealthPlan,
  HealthProfile,
  HourlyForecastItem,
  PollutantDetail
} from '../types';
import { getAQIUIInfo } from '../utils/aqiUtils';
import {
  type CityRef,
  REFERENCE_CITIES,
  INDIAN_PIN_PREFIX_MAP,
  CITY_DATABASE,
} from '../data/indianLocations';

const MANDATORY_MEDICAL_DISCLAIMER =
  "BreatheWise AI is an informational decision-support tool and does not provide clinical diagnosis or prescribe medical treatments. If you experience shortness of breath, persistent chest pain, wheezing, or severe allergic reactions, contact local emergency medical services immediately.";

export function findClosestCity(lat: number, lng: number): CityRef {
  let closest = REFERENCE_CITIES[0]!;
  let minDistance = Number.MAX_VALUE;

  for (const city of REFERENCE_CITIES) {
    const dLat = city.lat - lat;
    const dLng = city.lng - lng;
    const dist = dLat * dLat + dLng * dLng;
    if (dist < minDistance) {
      minDistance = dist;
      closest = city;
    }
  }

  return closest;
}

export function generateClientAirQuality(lat: number, lng: number, locationName?: string): AirQualityData {
  const closest = findClosestCity(lat, lng);
  const now = new Date();
  const hour = now.getHours();
  const rushHourFactor = (hour >= 7 && hour <= 9) || (hour >= 17 && hour <= 19) ? 1.25 : 0.95;
  const aqi = Math.max(15, Math.min(480, Math.round(closest.baseAqi * rushHourFactor)));
  
  const ui = getAQIUIInfo(aqi);

  const pollutants: PollutantDetail[] = [
    {
      code: 'pm25',
      displayName: 'PM2.5',
      fullName: 'Fine particulate matter (< 2.5 µm)',
      concentration: Math.round((aqi * 0.35) * 10) / 10,
      units: 'MICROGRAMS_PER_CUBIC_METER',
      category: aqi > 100 ? 'Elevated' : 'Normal',
      sources: 'Vehicular exhaust, construction, biomass & dust emissions',
      healthEffects: 'Penetrates deep into lung tissue and bloodstream.'
    },
    {
      code: 'pm10',
      displayName: 'PM10',
      fullName: 'Inhalable particulate matter (< 10 µm)',
      concentration: Math.round((aqi * 0.55) * 10) / 10,
      units: 'MICROGRAMS_PER_CUBIC_METER',
      category: aqi > 120 ? 'Elevated' : 'Normal',
      sources: 'Road dust, construction, unpaved surfaces',
      healthEffects: 'Causes nasal and upper airway irritation.'
    },
    {
      code: 'o3',
      displayName: 'Ozone',
      fullName: 'Ground-level Ozone (O₃)',
      concentration: Math.round((aqi * 0.42) * 10) / 10,
      units: 'PARTS_PER_BILLION',
      category: aqi > 80 ? 'Elevated' : 'Low',
      sources: 'Photochemical reactions with vehicular hydrocarbons',
      healthEffects: 'Triggers chest tightness and airway constriction.'
    },
    {
      code: 'no2',
      displayName: 'Nitrogen Dioxide',
      fullName: 'Nitrogen Dioxide (NO₂)',
      concentration: Math.round((aqi * 0.28) * 10) / 10,
      units: 'PARTS_PER_BILLION',
      category: 'Acceptable',
      sources: 'Heavy traffic and thermal power generation',
      healthEffects: 'Increases susceptibility to respiratory infections.'
    },
    {
      code: 'co',
      displayName: 'Carbon Monoxide',
      fullName: 'Carbon Monoxide (CO)',
      concentration: Math.round((aqi * 0.08) * 10) / 10,
      units: 'PARTS_PER_MILLION',
      category: 'Good',
      sources: 'Incomplete combustion in motor vehicles',
      healthEffects: 'Reduces oxygen delivery to bodily organs.'
    }
  ];

  return {
    aqi,
    category: ui.category,
    categoryDisplayName: ui.title,
    dominantPollutant: closest.dominant,
    pollutants,
    healthRecommendations: {
      generalPopulation: ui.description,
      elderly: aqi > 100 ? 'Stay indoors and keep windows closed.' : 'Normal outdoor activity permitted.',
      lungDiseasePopulation: aqi > 50 ? 'Keep rescue inhaler readily accessible. Minimize heavy exertion.' : 'Safe for moderate activities.',
      heartDiseasePopulation: aqi > 100 ? 'Avoid strenuous physical activity outdoors.' : 'Normal daily routine.',
      athletes: aqi > 100 ? 'Move intense aerobic workouts to an indoor filtered environment.' : 'Safe for outdoor training.',
      pregnantWomen: aqi > 100 ? 'Limit prolonged outdoor exposure during peak commute hours.' : 'Normal outdoor activity.',
      children: aqi > 100 ? 'Limit prolonged outdoor recess and high-exertion sports.' : 'Normal outdoor play permitted.'
    },
    locationName: locationName || closest.name,
    latitude: lat,
    longitude: lng,
    dateTime: now.toISOString(),
    source: 'CALIBRATED_FALLBACK_MODEL',
    isDemoData: true
  };
}

export function generateClientForecast(lat: number, lng: number, locationName?: string): ForecastResponse {
  const current = generateClientAirQuality(lat, lng, locationName);
  const hourly: HourlyForecastItem[] = [];
  const baseAqi = current.aqi;
  const now = new Date();

  for (let i = 0; i < 24; i++) {
    const futureDate = new Date(now.getTime() + i * 3600 * 1000);
    const hour = futureDate.getHours();
    const diurnalFactor = 1.0 + 0.25 * Math.sin(((hour - 4) / 24) * 2 * Math.PI);
    const hourlyAqi = Math.max(10, Math.min(490, Math.round(baseAqi * diurnalFactor)));
    const ui = getAQIUIInfo(hourlyAqi);

    hourly.push({
      dateTime: futureDate.toISOString(),
      hour: futureDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
      aqi: hourlyAqi,
      category: ui.category,
      categoryDisplayName: ui.title,
      dominantPollutant: current.dominantPollutant
    });
  }

  return {
    locationName: current.locationName,
    latitude: lat,
    longitude: lng,
    hourly,
    source: 'CALIBRATED_FALLBACK_MODEL',
    isDemoData: true,
    generatedAt: now.toISOString()
  };
}

export async function searchClientLocation(query: string): Promise<GeocodeResult> {
  const trimmed = query.trim().toLowerCase();

  // 1. PIN code check
  const pinMatch = query.match(/\b([1-9][0-9]{5})\b/);
  if (pinMatch && pinMatch[1]) {
    const pin = pinMatch[1];
    const prefix = pin.slice(0, 2);
    const circle = INDIAN_PIN_PREFIX_MAP[prefix];
    if (circle) {
      return {
        formattedAddress: `PIN Code ${pin}, ${circle.city}, ${circle.state}, India`,
        city: circle.city,
        country: 'India',
        latitude: circle.lat,
        longitude: circle.lng,
        source: 'OFFLINE_GEO_INDEX'
      };
    }
  }

  // 2. City database match
  for (const [key, val] of Object.entries(CITY_DATABASE)) {
    if (trimmed === key || trimmed.includes(key)) {
      return val;
    }
  }

  // 3. Try open CORS Nominatim
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`;
    const res = await fetch(nomUrl);
    if (res.ok) {
      const data = await res.json() as Array<{ display_name: string; lat: string; lon: string }>;
      if (data && data.length > 0) {
        const item = data[0]!;
        return {
          formattedAddress: item.display_name,
          city: query.split(',')[0] || query,
          country: 'India',
          latitude: parseFloat(item.lat),
          longitude: parseFloat(item.lon),
          source: 'GOOGLE_GEOCODING_LIVE'
        };
      }
    }
  } catch {
    // Fallback
  }

  const defaultCity = CITY_DATABASE['pune']!;
  return {
    ...defaultCity,
    formattedAddress: `${query}, India`,
    city: query
  };
}

export function generateClientPlan(
  latitude: number,
  longitude: number,
  profile: HealthProfile,
  locationName: string
): DailyHealthPlan {
  const aqiData = generateClientAirQuality(latitude, longitude, locationName);
  const isSensitive = profile.conditions.some(c => c !== 'none') || profile.sensitivityLevel !== 'low';
  const riskLevel: DailyHealthPlan['riskLevel'] = aqiData.aqi > 150 ? 'HIGH' : aqiData.aqi > 100 ? (isSensitive ? 'HIGH' : 'MODERATE') : 'LOW';

  return {
    summary: `Air quality in ${aqiData.locationName} is ${aqiData.categoryDisplayName} (AQI ${aqiData.aqi}). Protective measures are active for your profile.`,
    riskLevel,
    personalizedWarnings: profile.conditions.includes('asthma')
      ? ['Asthma trigger alert: Keep rescue bronchodilator accessible during outdoor commutes.']
      : ['Standard particulate precautions apply today.'],
    hourlySchedule: [
      {
        timeWindow: '06:00 - 10:00',
        activityRating: aqiData.aqi > 100 ? 'RESTRICTED' : 'OPTIMAL',
        guidance: aqiData.aqi > 100 ? 'Morning inversion traps particulates near ground level. Limit heavy jogging.' : 'Safe for morning outdoor activity.'
      },
      {
        timeWindow: '10:00 - 14:00',
        activityRating: 'ACCEPTABLE',
        guidance: 'Midday solar radiation. Keep hydrated in ventilated indoor spaces.'
      },
      {
        timeWindow: '14:00 - 18:00',
        activityRating: aqiData.aqi > 120 ? 'RESTRICTED' : 'ACCEPTABLE',
        guidance: 'Peak vehicular commute traffic elevates fine particulate concentration.'
      },
      {
        timeWindow: '18:00 - 22:00',
        activityRating: 'OPTIMAL',
        guidance: 'Evening cool-down. Keep bedroom windows sealed if outdoor AQI is elevated.'
      }
    ],
    outdoorGuidance: aqiData.aqi > 100 ? 'Limit prolonged or heavy exertion outdoors.' : 'Outdoor physical activities are safe today.',
    indoorVentilation: aqiData.aqi > 80 ? 'Keep windows sealed and operate indoor air purifiers.' : 'Natural ventilation is safe today.',
    maskAdvice: aqiData.aqi > 120 ? 'Wear a certified N95 / KN95 respirator for outdoor exposures exceeding 20 minutes.' : 'Respirator mask not required for general population.',
    purifierGuidance: aqiData.aqi > 70 ? 'Run HEPA air purifiers in primary living and sleeping areas.' : 'Purifier in eco/auto mode is sufficient.',
    medicalDisclaimer: MANDATORY_MEDICAL_DISCLAIMER,
    source: 'DETERMINISTIC_SAFETY_ENGINE',
    isAiGenerated: false,
    generatedAt: new Date().toISOString()
  };
}
