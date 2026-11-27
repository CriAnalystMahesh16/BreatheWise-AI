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

const MANDATORY_MEDICAL_DISCLAIMER =
  "BreatheWise AI is an informational decision-support tool and does not provide clinical diagnosis or prescribe medical treatments. If you experience shortness of breath, persistent chest pain, wheezing, or severe allergic reactions, contact local emergency medical services immediately.";

interface CityRef {
  name: string;
  lat: number;
  lng: number;
  baseAqi: number;
  dominant: string;
}

const REFERENCE_CITIES: CityRef[] = [
  // India - Maharashtra & West
  { name: 'Pune, Maharashtra, India', lat: 18.5204, lng: 73.8567, baseAqi: 125, dominant: 'pm25' },
  { name: 'Mumbai, Maharashtra, India', lat: 19.0760, lng: 72.8777, baseAqi: 145, dominant: 'pm25' },
  { name: 'Nagpur, Maharashtra, India', lat: 21.1458, lng: 79.0882, baseAqi: 118, dominant: 'pm25' },
  { name: 'Nashik, Maharashtra, India', lat: 19.9975, lng: 73.7898, baseAqi: 95, dominant: 'pm25' },
  { name: 'Ahmedabad, Gujarat, India', lat: 23.0225, lng: 72.5714, baseAqi: 165, dominant: 'pm25' },
  { name: 'Surat, Gujarat, India', lat: 21.1702, lng: 72.8311, baseAqi: 135, dominant: 'pm25' },
  { name: 'Goa, India', lat: 15.4909, lng: 73.8278, baseAqi: 45, dominant: 'o3' },

  // India - North & Central
  { name: 'Delhi, India', lat: 28.6139, lng: 77.2090, baseAqi: 245, dominant: 'pm25' },
  { name: 'Noida, Uttar Pradesh, India', lat: 28.5355, lng: 77.3910, baseAqi: 235, dominant: 'pm25' },
  { name: 'Gurugram, Haryana, India', lat: 28.4595, lng: 77.0266, baseAqi: 225, dominant: 'pm25' },
  { name: 'Lucknow, Uttar Pradesh, India', lat: 26.8467, lng: 80.9462, baseAqi: 210, dominant: 'pm25' },
  { name: 'Jaipur, Rajasthan, India', lat: 26.9124, lng: 75.7873, baseAqi: 160, dominant: 'pm25' },
  { name: 'Chandigarh, India', lat: 30.7333, lng: 76.7794, baseAqi: 155, dominant: 'pm25' },
  { name: 'Indore, Madhya Pradesh, India', lat: 22.7196, lng: 75.8577, baseAqi: 128, dominant: 'pm25' },
  { name: 'Patna, Bihar, India', lat: 25.5941, lng: 85.1376, baseAqi: 230, dominant: 'pm25' },

  // India - South & East
  { name: 'Bengaluru, Karnataka, India', lat: 12.9716, lng: 77.5946, baseAqi: 82, dominant: 'pm25' },
  { name: 'Hyderabad, Telangana, India', lat: 17.3850, lng: 78.4867, baseAqi: 115, dominant: 'pm25' },
  { name: 'Chennai, Tamil Nadu, India', lat: 13.0827, lng: 80.2707, baseAqi: 85, dominant: 'pm25' },
  { name: 'Kochi, Kerala, India', lat: 9.9312, lng: 76.2673, baseAqi: 52, dominant: 'pm25' },
  { name: 'Kolkata, West Bengal, India', lat: 22.5726, lng: 88.3639, baseAqi: 195, dominant: 'pm25' },

  // International
  { name: 'San Francisco, CA, USA', lat: 37.7749, lng: -122.4194, baseAqi: 38, dominant: 'pm25' },
  { name: 'New York, NY, USA', lat: 40.7128, lng: -74.0060, baseAqi: 62, dominant: 'o3' },
  { name: 'London, UK', lat: 51.5074, lng: -0.1278, baseAqi: 45, dominant: 'no2' },
  { name: 'Tokyo, Japan', lat: 35.6762, lng: 139.6503, baseAqi: 32, dominant: 'pm25' },
];

const INDIAN_PIN_PREFIX_MAP: Record<string, { city: string; state: string; lat: number; lng: number }> = {
  '11': { city: 'New Delhi', state: 'Delhi', lat: 28.6139, lng: 77.2090 },
  '12': { city: 'Gurugram / Faridabad', state: 'Haryana', lat: 28.4595, lng: 77.0266 },
  '13': { city: 'Karnal / Ambala', state: 'Haryana', lat: 29.6857, lng: 76.9905 },
  '14': { city: 'Ludhiana / Amritsar', state: 'Punjab', lat: 30.9010, lng: 75.8573 },
  '16': { city: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  '17': { city: 'Shimla', state: 'Himachal Pradesh', lat: 31.1048, lng: 77.1734 },
  '20': { city: 'Noida / Ghaziabad', state: 'Uttar Pradesh', lat: 28.5355, lng: 77.3910 },
  '22': { city: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  '24': { city: 'Dehradun / Haridwar', state: 'Uttarakhand', lat: 30.3165, lng: 78.0322 },
  '28': { city: 'Agra', state: 'Uttar Pradesh', lat: 27.1767, lng: 78.0081 },
  '30': { city: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  '38': { city: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
  '39': { city: 'Surat', state: 'Gujarat', lat: 21.1702, lng: 72.8311 },
  '40': { city: 'Mumbai', state: 'Maharashtra', lat: 19.0760, lng: 72.8777 },
  '41': { city: 'Pune / Pimpri-Chinchwad', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  '42': { city: 'Nashik', state: 'Maharashtra', lat: 19.9975, lng: 73.7898 },
  '44': { city: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lng: 79.0882 },
  '45': { city: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577 },
  '46': { city: 'Bhopal', state: 'Madhya Pradesh', lat: 23.2599, lng: 77.4126 },
  '50': { city: 'Hyderabad', state: 'Telangana', lat: 17.3850, lng: 78.4867 },
  '53': { city: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185 },
  '56': { city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  '60': { city: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  '68': { city: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
  '70': { city: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  '75': { city: 'Bhubaneswar', state: 'Odisha', lat: 20.2961, lng: 85.8245 },
  '78': { city: 'Guwahati', state: 'Assam', lat: 26.1445, lng: 91.7362 },
  '80': { city: 'Patna', state: 'Bihar', lat: 25.5941, lng: 85.1376 },
};

const CITY_DATABASE: Record<string, GeocodeResult> = {
  'pune': { formattedAddress: 'Pune, Maharashtra, India', city: 'Pune', country: 'India', latitude: 18.5204, longitude: 73.8567, source: 'OFFLINE_GEO_INDEX' },
  'mumbai': { formattedAddress: 'Mumbai, Maharashtra, India', city: 'Mumbai', country: 'India', latitude: 19.0760, longitude: 72.8777, source: 'OFFLINE_GEO_INDEX' },
  'delhi': { formattedAddress: 'New Delhi, Delhi, India', city: 'Delhi', country: 'India', latitude: 28.6139, longitude: 77.2090, source: 'OFFLINE_GEO_INDEX' },
  'new delhi': { formattedAddress: 'New Delhi, Delhi, India', city: 'New Delhi', country: 'India', latitude: 28.6139, longitude: 77.2090, source: 'OFFLINE_GEO_INDEX' },
  'bengaluru': { formattedAddress: 'Bengaluru, Karnataka, India', city: 'Bengaluru', country: 'India', latitude: 12.9716, longitude: 77.5946, source: 'OFFLINE_GEO_INDEX' },
  'bangalore': { formattedAddress: 'Bengaluru, Karnataka, India', city: 'Bengaluru', country: 'India', latitude: 12.9716, longitude: 77.5946, source: 'OFFLINE_GEO_INDEX' },
  'hyderabad': { formattedAddress: 'Hyderabad, Telangana, India', city: 'Hyderabad', country: 'India', latitude: 17.3850, longitude: 78.4867, source: 'OFFLINE_GEO_INDEX' },
  'chennai': { formattedAddress: 'Chennai, Tamil Nadu, India', city: 'Chennai', country: 'India', latitude: 13.0827, longitude: 80.2707, source: 'OFFLINE_GEO_INDEX' },
  'kolkata': { formattedAddress: 'Kolkata, West Bengal, India', city: 'Kolkata', country: 'India', latitude: 22.5726, longitude: 88.3639, source: 'OFFLINE_GEO_INDEX' },
  'ahmedabad': { formattedAddress: 'Ahmedabad, Gujarat, India', city: 'Ahmedabad', country: 'India', latitude: 23.0225, longitude: 72.5714, source: 'OFFLINE_GEO_INDEX' },
  'jaipur': { formattedAddress: 'Jaipur, Rajasthan, India', city: 'Jaipur', country: 'India', latitude: 26.9124, longitude: 75.7873, source: 'OFFLINE_GEO_INDEX' },
  'hinjewadi': { formattedAddress: 'Hinjewadi, Pune, Maharashtra, India', city: 'Hinjewadi', country: 'India', latitude: 18.5913, longitude: 73.7389, source: 'OFFLINE_GEO_INDEX' },
  'kothrud': { formattedAddress: 'Kothrud, Pune, Maharashtra, India', city: 'Kothrud', country: 'India', latitude: 18.5074, longitude: 73.8077, source: 'OFFLINE_GEO_INDEX' },
  'noida': { formattedAddress: 'Noida, Uttar Pradesh, India', city: 'Noida', country: 'India', latitude: 28.5355, longitude: 77.3910, source: 'OFFLINE_GEO_INDEX' },
  'gurgaon': { formattedAddress: 'Gurugram, Haryana, India', city: 'Gurgaon', country: 'India', latitude: 28.4595, longitude: 77.0266, source: 'OFFLINE_GEO_INDEX' },
  'san francisco': { formattedAddress: 'San Francisco, CA, USA', city: 'San Francisco', country: 'USA', latitude: 37.7749, longitude: -122.4194, source: 'OFFLINE_GEO_INDEX' },
  'london': { formattedAddress: 'London, UK', city: 'London', country: 'UK', latitude: 51.5074, longitude: -0.1278, source: 'OFFLINE_GEO_INDEX' },
  'tokyo': { formattedAddress: 'Tokyo, Japan', city: 'Tokyo', country: 'Japan', latitude: 35.6762, longitude: 139.6503, source: 'OFFLINE_GEO_INDEX' }
};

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
