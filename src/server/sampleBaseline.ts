import type {
  AirQualityForecast,
  AirQualityHistory,
  AirQualitySnapshot,
  AqiIndexInfo,
  GeocodeLocationResult,
  HourlyForecastPoint,
  SolarUvTelemetry,
} from '../shared/types.ts';

export interface PresetLocation {
  label: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  baselineUaqi: number;
  baselineEpa: number;
  pm25: number;
  o3: number;
  no2: number;
}

export const PRESET_LOCATIONS: readonly [PresetLocation, ...PresetLocation[]] = [
  {
    label: 'San Francisco, CA',
    formattedAddress: 'San Francisco, CA, USA',
    latitude: 37.7749,
    longitude: -122.4194,
    baselineUaqi: 78,
    baselineEpa: 36,
    pm25: 8.4,
    o3: 38.2,
    no2: 14.5,
  },
  {
    label: 'Los Angeles, CA',
    formattedAddress: 'Los Angeles, CA, USA',
    latitude: 34.0522,
    longitude: -118.2437,
    baselineUaqi: 54,
    baselineEpa: 82,
    pm25: 22.8,
    o3: 54.0,
    no2: 29.4,
  },
  {
    label: 'New York, NY',
    formattedAddress: 'New York, NY, USA',
    latitude: 40.7128,
    longitude: -74.006,
    baselineUaqi: 68,
    baselineEpa: 52,
    pm25: 13.2,
    o3: 41.5,
    no2: 21.8,
  },
  {
    label: 'London, UK',
    formattedAddress: 'London, United Kingdom',
    latitude: 51.5072,
    longitude: -0.1276,
    baselineUaqi: 72,
    baselineEpa: 44,
    pm25: 10.6,
    o3: 34.1,
    no2: 24.0,
  },
  {
    label: 'Tokyo, Japan',
    formattedAddress: 'Tokyo, Japan',
    latitude: 35.6762,
    longitude: 139.6503,
    baselineUaqi: 75,
    baselineEpa: 40,
    pm25: 9.8,
    o3: 36.7,
    no2: 18.9,
  },
  {
    label: 'New Delhi, India',
    formattedAddress: 'New Delhi, Delhi, India',
    latitude: 28.6139,
    longitude: 77.209,
    baselineUaqi: 24,
    baselineEpa: 174,
    pm25: 96.5,
    o3: 48.2,
    no2: 41.0,
  },
];

function findNearestPreset(latitude: number, longitude: number) {
  let best = PRESET_LOCATIONS[0];
  let bestDist = Infinity;
  for (const item of PRESET_LOCATIONS) {
    const d =
      Math.pow(item.latitude - latitude, 2) + Math.pow(item.longitude - longitude, 2);
    if (d < bestDist) {
      bestDist = d;
      best = item;
    }
  }
  return best;
}

export function buildSampleCurrentSnapshot(
  latitude: number,
  longitude: number,
  label: string | undefined,
  reason: string,
): AirQualitySnapshot {
  const nearest = findNearestPreset(latitude, longitude);
  const nowIso = new Date().toISOString();
  const resolvedLabel =
    label ||
    (Math.abs(nearest.latitude - latitude) < 0.3 &&
    Math.abs(nearest.longitude - longitude) < 0.3
      ? nearest.label
      : `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`);

  return {
    location: {
      latitude,
      longitude,
      label: resolvedLabel,
      formattedAddress:
        resolvedLabel === nearest.label ? nearest.formattedAddress : resolvedLabel,
    },
    dateTime: nowIso,
    fetchedAt: nowIso,
    regionCode: 'sample',
    indexes: [
      {
        code: 'uaqi',
        displayName: 'Universal AQI (Sample Baseline)',
        aqi: nearest.baselineUaqi,
        aqiDisplay: String(nearest.baselineUaqi),
        category:
          nearest.baselineUaqi >= 60
            ? 'Good air quality'
            : nearest.baselineUaqi >= 40
              ? 'Moderate air quality'
              : 'Low air quality',
        dominantPollutant: 'pm25',
      },
      {
        code: 'usa_epa',
        displayName: 'AQI (US EPA Baseline)',
        aqi: nearest.baselineEpa,
        aqiDisplay: String(nearest.baselineEpa),
        category:
          nearest.baselineEpa <= 50
            ? 'Good air quality'
            : nearest.baselineEpa <= 100
              ? 'Moderate air quality'
              : 'Unhealthy air quality',
        dominantPollutant: 'pm25',
      },
    ],
    pollutants: [
      {
        code: 'pm25',
        displayName: 'PM2.5',
        fullName: 'Fine particulate matter (<2.5µm)',
        concentration: { value: nearest.pm25, units: 'MICROGRAMS_PER_CUBIC_METER' },
        additionalInfo: {
          sources: 'Vehicle exhaust, industrial combustion, regional smoke.',
          effects: 'Can penetrate deep into alveoli and trigger airway irritation.',
        },
      },
      {
        code: 'pm10',
        displayName: 'PM10',
        fullName: 'Inhalable particulate matter (<10µm)',
        concentration: {
          value: Number((nearest.pm25 * 1.85).toFixed(1)),
          units: 'MICROGRAMS_PER_CUBIC_METER',
        },
        additionalInfo: {
          sources: 'Road dust, construction activity, windblown particulates.',
          effects: 'May irritate upper airways, eyes, and nasal passages.',
        },
      },
      {
        code: 'o3',
        displayName: 'O3',
        fullName: 'Ground-level ozone',
        concentration: { value: nearest.o3, units: 'PARTS_PER_BILLION' },
        additionalInfo: {
          sources: 'Sunlight-driven reaction between NOx and volatile organic compounds.',
          effects: 'Can reduce lung function during afternoon outdoor exertion.',
        },
      },
      {
        code: 'no2',
        displayName: 'NO2',
        fullName: 'Nitrogen dioxide',
        concentration: { value: nearest.no2, units: 'PARTS_PER_BILLION' },
        additionalInfo: {
          sources: 'Motor vehicle traffic and fossil-fuel power generation.',
          effects: 'Aggravates bronchial inflammation in sensitive groups.',
        },
      },
    ],
    healthRecommendations: {
      generalPopulation:
        nearest.baselineEpa <= 50
          ? 'Sample baseline indicates comfortable air quality for routine outdoor plans.'
          : 'Sample baseline indicates elevated particulates; pace vigorous outdoor sessions.',
      athletes:
        nearest.baselineEpa <= 50
          ? 'Suitable for sustained outdoor training.'
          : 'Shift peak cardio away from busy road corridors or move indoors.',
      lungDiseasePopulation:
        'Verify with live local sensors when connected; keep rescue plan accessible during hazy periods.',
      heartDiseasePopulation:
        'Avoid prolonged exertion near high-traffic arterials during peak hours.',
      children: 'Prefer morning or evening outdoor play when ozone levels are lower.',
      elderly: 'Monitor comfort outdoors and keep indoor ventilation filtered.',
      pregnantWomen: 'Limit extended exposure during high-traffic commute windows.',
    },
    dataSource: 'sample_baseline',
    isDemoFallback: true,
    fallbackReason: reason,
  };
}

function buildSampleHourlyIndexes(uaqi: number, epa: number): AqiIndexInfo[] {
  return [
    {
      code: 'uaqi',
      displayName: 'Universal AQI (Sample Baseline)',
      aqi: uaqi,
      aqiDisplay: String(uaqi),
      category: uaqi >= 60 ? 'Good air quality' : 'Moderate air quality',
      dominantPollutant: 'pm25',
    },
    {
      code: 'usa_epa',
      displayName: 'AQI (US EPA Baseline)',
      aqi: epa,
      aqiDisplay: String(epa),
      category: epa <= 50 ? 'Good air quality' : 'Moderate air quality',
      dominantPollutant: 'pm25',
    },
  ];
}

export function buildSampleForecast(
  latitude: number,
  longitude: number,
  reason: string,
): AirQualityForecast {
  const nearest = findNearestPreset(latitude, longitude);
  const now = Date.now();
  const hourlyForecasts: HourlyForecastPoint[] = [];

  for (let h = 1; h <= 48; h++) {
    const dt = new Date(now + h * 3600_000);
    const hourOfDay = dt.getUTCHours();
    // Realistic diurnal curve: cleaner early morning, higher afternoon ozone/traffic
    const diurnalOffset = Math.round(Math.sin(((hourOfDay - 6) / 24) * Math.PI * 2) * 10);
    const uaqi = Math.max(5, Math.min(98, nearest.baselineUaqi - diurnalOffset));
    const epa = Math.max(10, Math.min(300, nearest.baselineEpa + diurnalOffset * 2));

    hourlyForecasts.push({
      dateTime: dt.toISOString(),
      indexes: buildSampleHourlyIndexes(uaqi, epa),
    });
  }

  return {
    location: { latitude, longitude },
    regionCode: 'sample',
    fetchedAt: new Date(now).toISOString(),
    hourlyForecasts,
    dataSource: 'sample_baseline',
    isDemoFallback: true,
    fallbackReason: reason,
  };
}

export function buildSampleHistory(
  latitude: number,
  longitude: number,
  reason: string,
): AirQualityHistory {
  const nearest = findNearestPreset(latitude, longitude);
  const now = Date.now();
  const hoursInfo: HourlyForecastPoint[] = [];

  for (let h = 24; h >= 1; h--) {
    const dt = new Date(now - h * 3600_000);
    const offset = Math.round(Math.cos((h / 24) * Math.PI * 2) * 8);
    const uaqi = Math.max(5, Math.min(98, nearest.baselineUaqi + offset));
    const epa = Math.max(10, Math.min(300, nearest.baselineEpa - offset * 2));
    hoursInfo.push({
      dateTime: dt.toISOString(),
      indexes: buildSampleHourlyIndexes(uaqi, epa),
    });
  }

  return {
    location: { latitude, longitude },
    regionCode: 'sample',
    fetchedAt: new Date(now).toISOString(),
    hoursInfo,
    dataSource: 'sample_baseline',
    isDemoFallback: true,
    fallbackReason: reason,
  };
}

export function matchPresetGeocode(query: string): GeocodeLocationResult | null {
  const normalized = query.toLowerCase().trim();
  const match = PRESET_LOCATIONS.find(
    (p) =>
      p.label.toLowerCase().includes(normalized) ||
      p.formattedAddress.toLowerCase().includes(normalized),
  );
  if (!match) return null;
  return {
    formattedAddress: match.formattedAddress,
    label: match.label,
    latitude: match.latitude,
    longitude: match.longitude,
    dataSource: 'preset_fallback',
  };
}

export function buildSampleSolarUv(
  latitude: number,
  longitude: number,
  options: {
    uvFallbackReason?: string;
    solarFallbackReason?: string;
  } = {},
): SolarUvTelemetry {
  // Approximate local solar hour from longitude & UTC hour for realistic day/night UV baseline
  const now = new Date();
  const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
  const localSolarHour = (((utcHours + longitude / 15) % 24) + 24) % 24;
  const isDaytime = localSolarHour >= 6.5 && localSolarHour <= 18.5;

  const latFactor = Math.max(0.2, Math.cos((Math.abs(latitude) * Math.PI) / 180));
  const noonBell = isDaytime
    ? Math.max(0, Math.sin(((localSolarHour - 6.5) / 12) * Math.PI))
    : 0;
  const estimatedUv = isDaytime ? Math.max(1, Math.round(noonBell * 9 * latFactor)) : 0;

  // Higher-latitude cities receive fewer annual sunshine hours than sunbelt cities
  const maxSunshineHoursPerYear = Math.round(1350 + latFactor * 720);
  const medianSunshineHoursPerYear = Math.round(maxSunshineHoursPerYear * 0.84);

  return {
    location: { latitude, longitude },
    fetchedAt: now.toISOString(),
    uvIndex: estimatedUv,
    isDaytime,
    cloudCoverPercent: isDaytime ? 24 : 35,
    weatherSummary: isDaytime ? 'Partly Sunny (Sample)' : 'Clear Night (Sample)',
    uvDataSource: 'sample_baseline',
    uvIsDemoFallback: true,
    uvFallbackReason: options.uvFallbackReason,
    solarDataSource: 'sample_baseline',
    solarIsDemoFallback: true,
    solarFallbackReason: options.solarFallbackReason,
    maxSunshineHoursPerYear,
    medianSunshineHoursPerYear,
    carbonOffsetKgPerMwh: 380,
    imageryQuality: 'BASE',
  };
}

