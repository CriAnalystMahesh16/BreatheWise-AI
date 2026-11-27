export const SENSITIVITY_PROFILES = [
  'general',
  'athletes',
  'children_elderly',
  'respiratory',
  'heart_condition',
  'pregnant',
] as const;

export type SensitivityProfile = (typeof SENSITIVITY_PROFILES)[number];

export const AQI_STANDARDS = ['uaqi', 'usa_epa'] as const;
export type AqiStandard = (typeof AQI_STANDARDS)[number];

export const DATA_SOURCES = ['live_google_aq', 'sample_baseline'] as const;
export type DataSourceKind = (typeof DATA_SOURCES)[number];

export const HEATMAP_TYPES = [
  'US_AQI',
  'UAQI_RED_GREEN',
  'UAQI_INDIGO_PERSIAN',
  'PM25_INDIGO_PERSIAN',
] as const;
export type HeatmapType = (typeof HEATMAP_TYPES)[number];

export type ActivityIntensity = 'rest' | 'moderate_walk' | 'vigorous_run';

export interface AqiColor {
  red?: number;
  green?: number;
  blue?: number;
  alpha?: number;
}

export interface AqiIndexInfo {
  code: string;
  displayName: string;
  aqi: number;
  aqiDisplay: string;
  category: string;
  dominantPollutant?: string;
  color?: AqiColor;
}

export interface PollutantConcentration {
  value: number;
  units: string;
}

export interface PollutantAdditionalInfo {
  sources?: string;
  effects?: string;
}

export interface PollutantDetail {
  code: string;
  displayName: string;
  fullName: string;
  concentration?: PollutantConcentration;
  additionalInfo?: PollutantAdditionalInfo;
}

export interface HealthRecommendations {
  generalPopulation?: string;
  elderly?: string;
  lungDiseasePopulation?: string;
  heartDiseasePopulation?: string;
  athletes?: string;
  pregnantWomen?: string;
  children?: string;
}

export interface AirQualitySnapshot {
  location: {
    latitude: number;
    longitude: number;
    label: string;
    formattedAddress?: string;
  };
  dateTime: string;
  fetchedAt: string;
  regionCode: string;
  indexes: AqiIndexInfo[];
  pollutants: PollutantDetail[];
  healthRecommendations: HealthRecommendations;
  dataSource: DataSourceKind;
  isDemoFallback: boolean;
  fallbackReason?: string;
}

export interface HourlyForecastPoint {
  dateTime: string;
  indexes: AqiIndexInfo[];
  pollutants?: PollutantDetail[];
  healthRecommendations?: HealthRecommendations;
}

export interface AirQualityForecast {
  location: {
    latitude: number;
    longitude: number;
  };
  regionCode: string;
  fetchedAt: string;
  hourlyForecasts: HourlyForecastPoint[];
  dataSource: DataSourceKind;
  isDemoFallback: boolean;
  fallbackReason?: string;
}

export interface AirQualityHistory {
  location: {
    latitude: number;
    longitude: number;
  };
  regionCode: string;
  fetchedAt: string;
  hoursInfo: HourlyForecastPoint[];
  dataSource: DataSourceKind;
  isDemoFallback: boolean;
  fallbackReason?: string;
}

export interface GeocodeLocationResult {
  placeId?: string;
  formattedAddress: string;
  label: string;
  latitude: number;
  longitude: number;
  dataSource: 'live_google_geocoding' | 'preset_fallback';
}

export interface PlanTimeBlock {
  timeRange: string;
  activity: string;
  guidance: string;
  precaution: string;
}

export interface DailyPlanOutput {
  headline: string;
  summary: string;
  bestWindow: string;
  riskLevelLabel: string;
  timeBlocks: PlanTimeBlock[];
  recommendations: string[];
  indoorAirActions: string[];
  safetyDisclaimer: string;
  generatedAt: string;
  model: string;
}

export interface AssistantTurn {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface AssistantReply {
  reply: string;
  safetyNotice: string;
  groundedTimestamp: string;
  model: string;
}

export interface UserProfileDoc {
  userId: string;
  displayName: string;
  sensitivityProfile: SensitivityProfile;
  aqiStandard: AqiStandard;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface SavedLocationDoc {
  locationId: string;
  userId: string;
  label: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface SavedPlanDoc {
  planId: string;
  userId: string;
  locationLabel: string;
  aqiSnapshot: number;
  sensitivityProfile: SensitivityProfile;
  summary: string;
  bestWindow: string;
  recommendations: string[];
  dataSource: DataSourceKind;
  createdAt: unknown;
}

export interface SolarUvTelemetry {
  location: {
    latitude: number;
    longitude: number;
  };
  fetchedAt: string;
  uvIndex: number;
  isDaytime: boolean;
  cloudCoverPercent?: number;
  temperatureC?: number;
  relativeHumidityPercent?: number;
  weatherSummary?: string;
  uvDataSource: 'live_google_weather' | 'sample_baseline';
  uvIsDemoFallback: boolean;
  uvFallbackReason?: string;
  solarDataSource: 'live_google_solar' | 'sample_baseline';
  solarIsDemoFallback: boolean;
  solarFallbackReason?: string;
  maxSunshineHoursPerYear?: number;
  medianSunshineHoursPerYear?: number;
  carbonOffsetKgPerMwh?: number;
  roofAreaMeters2?: number;
  imageryQuality?: 'HIGH' | 'MEDIUM' | 'BASE';
  imageryDate?: string;
}

