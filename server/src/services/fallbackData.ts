import { AirQualityData, ForecastResponse, HourlyForecastItem, PollutantDetail } from '../types/index.js';
import { getAQICategory, getAQIMeta } from '../utils/aqiCalculator.js';

interface CityProfile {
  name: string;
  lat: number;
  lng: number;
  baseAqi: number;
  dominant: string;
}

const REFERENCE_CITIES: CityProfile[] = [
  // India - Maharashtra & West
  { name: 'Pune, Maharashtra, India', lat: 18.5204, lng: 73.8567, baseAqi: 125, dominant: 'pm25' },
  { name: 'Mumbai, Maharashtra, India', lat: 19.0760, lng: 72.8777, baseAqi: 145, dominant: 'pm25' },
  { name: 'Nagpur, Maharashtra, India', lat: 21.1458, lng: 79.0882, baseAqi: 118, dominant: 'pm25' },
  { name: 'Nashik, Maharashtra, India', lat: 19.9975, lng: 73.7898, baseAqi: 95, dominant: 'pm25' },
  { name: 'Chhatrapati Sambhajinagar, Maharashtra, India', lat: 19.8762, lng: 75.3433, baseAqi: 110, dominant: 'pm25' },
  { name: 'Ahmedabad, Gujarat, India', lat: 23.0225, lng: 72.5714, baseAqi: 165, dominant: 'pm25' },
  { name: 'Surat, Gujarat, India', lat: 21.1702, lng: 72.8311, baseAqi: 135, dominant: 'pm25' },
  { name: 'Goa, India', lat: 15.4909, lng: 73.8278, baseAqi: 45, dominant: 'o3' },

  // India - North & Central
  { name: 'Delhi, India', lat: 28.6139, lng: 77.2090, baseAqi: 245, dominant: 'pm25' },
  { name: 'Noida, Uttar Pradesh, India', lat: 28.5355, lng: 77.3910, baseAqi: 235, dominant: 'pm25' },
  { name: 'Gurugram, Haryana, India', lat: 28.4595, lng: 77.0266, baseAqi: 225, dominant: 'pm25' },
  { name: 'Lucknow, Uttar Pradesh, India', lat: 26.8467, lng: 80.9462, baseAqi: 210, dominant: 'pm25' },
  { name: 'Kanpur, Uttar Pradesh, India', lat: 26.4499, lng: 80.3319, baseAqi: 215, dominant: 'pm25' },
  { name: 'Jaipur, Rajasthan, India', lat: 26.9124, lng: 75.7873, baseAqi: 160, dominant: 'pm25' },
  { name: 'Chandigarh, India', lat: 30.7333, lng: 76.7794, baseAqi: 155, dominant: 'pm25' },
  { name: 'Indore, Madhya Pradesh, India', lat: 22.7196, lng: 75.8577, baseAqi: 128, dominant: 'pm25' },
  { name: 'Bhopal, Madhya Pradesh, India', lat: 23.2599, lng: 77.4126, baseAqi: 132, dominant: 'pm25' },
  { name: 'Patna, Bihar, India', lat: 25.5941, lng: 85.1376, baseAqi: 230, dominant: 'pm25' },
  { name: 'Dehradun, Uttarakhand, India', lat: 30.3165, lng: 78.0322, baseAqi: 98, dominant: 'pm25' },
  { name: 'Srinagar, Jammu and Kashmir, India', lat: 34.0837, lng: 74.7973, baseAqi: 82, dominant: 'pm25' },

  // India - South & East
  { name: 'Bengaluru, Karnataka, India', lat: 12.9716, lng: 77.5946, baseAqi: 82, dominant: 'pm25' },
  { name: 'Hyderabad, Telangana, India', lat: 17.3850, lng: 78.4867, baseAqi: 115, dominant: 'pm25' },
  { name: 'Chennai, Tamil Nadu, India', lat: 13.0827, lng: 80.2707, baseAqi: 85, dominant: 'pm25' },
  { name: 'Kochi, Kerala, India', lat: 9.9312, lng: 76.2673, baseAqi: 52, dominant: 'pm25' },
  { name: 'Visakhapatnam, Andhra Pradesh, India', lat: 17.6868, lng: 83.2185, baseAqi: 92, dominant: 'pm25' },
  { name: 'Kolkata, West Bengal, India', lat: 22.5726, lng: 88.3639, baseAqi: 195, dominant: 'pm25' },
  { name: 'Bhubaneswar, Odisha, India', lat: 20.2961, lng: 85.8245, baseAqi: 112, dominant: 'pm25' },
  { name: 'Guwahati, Assam, India', lat: 26.1445, lng: 91.7362, baseAqi: 98, dominant: 'pm25' },

  // International References
  { name: 'San Francisco, CA, USA', lat: 37.7749, lng: -122.4194, baseAqi: 38, dominant: 'pm25' },
  { name: 'New York, NY, USA', lat: 40.7128, lng: -74.0060, baseAqi: 62, dominant: 'o3' },
  { name: 'London, UK', lat: 51.5074, lng: -0.1278, baseAqi: 45, dominant: 'no2' },
  { name: 'Tokyo, Japan', lat: 35.6762, lng: 139.6503, baseAqi: 32, dominant: 'pm25' },
  { name: 'Sydney, Australia', lat: -33.8688, lng: 151.2093, baseAqi: 28, dominant: 'o3' },
  { name: 'Paris, France', lat: 48.8566, lng: 2.3522, baseAqi: 54, dominant: 'no2' },
  { name: 'Los Angeles, CA, USA', lat: 34.0522, lng: -118.2437, baseAqi: 88, dominant: 'o3' }
];

export function findClosestCity(lat: number, lng: number): CityProfile {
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

export function generateCalibratedFallbackAQI(lat: number, lng: number): AirQualityData {
  const closest = findClosestCity(lat, lng);
  const now = new Date();
  
  // Calculate day cycle variation (higher in morning/evening rush hours)
  const hour = now.getHours();
  const rushHourFactor = (hour >= 7 && hour <= 9) || (hour >= 17 && hour <= 19) ? 1.25 : 0.95;
  const aqi = Math.max(15, Math.min(480, Math.round(closest.baseAqi * rushHourFactor)));
  
  const category = getAQICategory(aqi);
  const meta = getAQIMeta(aqi);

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
    category,
    categoryDisplayName: meta.displayName,
    dominantPollutant: closest.dominant,
    pollutants,
    healthRecommendations: {
      generalPopulation: meta.healthImplications,
      elderly: aqi > 100 ? 'Stay indoors and keep windows closed.' : 'Normal outdoor activity permitted.',
      lungDiseasePopulation: aqi > 50 ? 'Keep rescue inhaler readily accessible. Minimize heavy exertion.' : 'Safe for moderate activities.',
      heartDiseasePopulation: aqi > 100 ? 'Avoid strenuous physical activity outdoors.' : 'Normal daily routine.',
      athletes: aqi > 100 ? 'Move intense aerobic workouts to an indoor filtered environment.' : 'Safe for outdoor training.',
      pregnantWomen: aqi > 100 ? 'Limit prolonged outdoor exposure during peak commute hours.' : 'Normal outdoor activity.',
      children: aqi > 100 ? 'Limit prolonged outdoor recess and high-exertion sports.' : 'Normal outdoor play permitted.'
    },
    locationName: closest.name,
    latitude: lat,
    longitude: lng,
    dateTime: now.toISOString(),
    source: 'CALIBRATED_FALLBACK_MODEL',
    isDemoData: true
  };
}

export function generateCalibratedFallbackForecast(lat: number, lng: number): ForecastResponse {
  const current = generateCalibratedFallbackAQI(lat, lng);
  const hourly: HourlyForecastItem[] = [];
  const baseAqi = current.aqi;

  const now = new Date();
  for (let i = 0; i < 24; i++) {
    const futureDate = new Date(now.getTime() + i * 3600 * 1000);
    const hour = futureDate.getHours();
    
    // Day curve: peaks at 8-9am and 6-7pm, lowest at 2-4am
    const diurnalFactor = 1.0 + 0.25 * Math.sin(((hour - 4) / 24) * 2 * Math.PI);
    const hourlyAqi = Math.max(10, Math.min(490, Math.round(baseAqi * diurnalFactor)));
    const cat = getAQICategory(hourlyAqi);
    const meta = getAQIMeta(hourlyAqi);

    hourly.push({
      dateTime: futureDate.toISOString(),
      hour: futureDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }),
      aqi: hourlyAqi,
      category: cat,
      categoryDisplayName: meta.displayName,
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
