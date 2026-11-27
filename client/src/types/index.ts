export type AQICategory = 
  | 'GOOD' 
  | 'MODERATE' 
  | 'UNHEALTHY_SENSITIVE' 
  | 'UNHEALTHY' 
  | 'VERY_UNHEALTHY' 
  | 'HAZARDOUS';

export interface LocationCoords {
  latitude: number;
  longitude: number;
}

export interface PollutantDetail {
  code: string;
  displayName: string;
  fullName: string;
  concentration: number;
  units: string;
  category?: string;
  sources?: string;
  healthEffects?: string;
}

export interface HealthRecommendations {
  generalPopulation: string;
  elderly: string;
  lungDiseasePopulation: string;
  heartDiseasePopulation: string;
  athletes: string;
  pregnantWomen: string;
  children: string;
}

export interface AirQualityData {
  aqi: number;
  category: AQICategory;
  categoryDisplayName: string;
  dominantPollutant: string;
  pollutants: PollutantDetail[];
  healthRecommendations: HealthRecommendations;
  locationName: string;
  latitude: number;
  longitude: number;
  dateTime: string;
  source: 'GOOGLE_AIR_QUALITY_API_LIVE' | 'CALIBRATED_FALLBACK_MODEL';
  isDemoData: boolean;
  cachedAt?: string;
}

export interface HourlyForecastItem {
  dateTime: string;
  hour: string;
  aqi: number;
  category: AQICategory;
  categoryDisplayName: string;
  dominantPollutant: string;
}

export interface ForecastResponse {
  locationName: string;
  latitude: number;
  longitude: number;
  hourly: HourlyForecastItem[];
  source: 'GOOGLE_AIR_QUALITY_API_LIVE' | 'CALIBRATED_FALLBACK_MODEL';
  isDemoData: boolean;
  generatedAt: string;
}

export interface HealthProfile {
  conditions: Array<'asthma' | 'copd' | 'allergies' | 'heart_disease' | 'none'>;
  lifestyle: Array<'athlete_outdoor' | 'parent_child' | 'commuter' | 'elderly' | 'pregnancy'>;
  sensitivityLevel: 'low' | 'moderate' | 'high';
}

export interface HourlyPlanItem {
  timeWindow: string;
  activityRating: 'OPTIMAL' | 'ACCEPTABLE' | 'RESTRICTED' | 'AVOID';
  guidance: string;
}

export interface DailyHealthPlan {
  summary: string;
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  personalizedWarnings: string[];
  hourlySchedule: HourlyPlanItem[];
  outdoorGuidance: string;
  indoorVentilation: string;
  maskAdvice: string;
  purifierGuidance: string;
  medicalDisclaimer: string;
  source: 'GEMINI_AI_LIVE' | 'DETERMINISTIC_SAFETY_ENGINE';
  isAiGenerated: boolean;
  generatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  hasEmergencyWarning?: boolean;
  source?: 'GEMINI_AI_LIVE' | 'DETERMINISTIC_SAFETY_ENGINE';
}

export interface GeocodeResult {
  formattedAddress: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  source: 'GOOGLE_GEOCODING_LIVE' | 'OFFLINE_GEO_INDEX';
}

export interface SystemHealthStatus {
  service: string;
  status: string;
  uptimeSeconds: number;
  timestamp: string;
  integrations: {
    googleAirQualityApi: { configured: boolean; mode: string };
    googleGeocodingApi: { configured: boolean; mode: string };
    geminiAiApi: { configured: boolean; mode: string };
  };
  cache: {
    size: number;
    hits: number;
    misses: number;
    hitRatio: string;
  };
}
