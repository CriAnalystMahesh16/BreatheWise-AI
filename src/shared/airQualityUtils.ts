import type {
  ActivityIntensity,
  AirQualitySnapshot,
  AqiIndexInfo,
  AqiStandard,
  HealthRecommendations,
  HourlyForecastPoint,
  SensitivityProfile,
} from './types.ts';

export {
  classifyAqi,
  classifyUvIndex,
  type AqiClassification,
  type UvClassification,
} from './aqiClassification.ts';

export const SENSITIVITY_LABELS: Record<SensitivityProfile, string> = {
  general: 'General Population',
  athletes: 'Outdoor Athletes',
  children_elderly: 'Children & Older Adults',
  respiratory: 'Asthma & Respiratory',
  heart_condition: 'Cardiovascular Sensitivity',
  pregnant: 'Pregnancy',
};

/**
 * Selects the preferred AQI index object from Google Air Quality indexes array,
 * falling back cleanly if the requested standard is unavailable for a region.
 */
export function selectPrimaryIndex(
  indexes: AqiIndexInfo[],
  preferredStandard: AqiStandard,
): { index: AqiIndexInfo; matchedStandard: AqiStandard } {
  const exact = indexes.find((idx) => idx.code === preferredStandard);
  if (exact) {
    return { index: exact, matchedStandard: preferredStandard };
  }
  const uaqi = indexes.find((idx) => idx.code === 'uaqi');
  if (uaqi) {
    return { index: uaqi, matchedStandard: 'uaqi' };
  }
  const first = indexes[0];
  if (first) {
    return {
      index: first,
      matchedStandard: first.code === 'usa_epa' ? 'usa_epa' : 'uaqi',
    };
  }
  return {
    index: {
      code: 'uaqi',
      displayName: 'Universal AQI',
      aqi: 0,
      aqiDisplay: '0',
      category: 'Unavailable',
    },
    matchedStandard: 'uaqi',
  };
}

export function getHealthRecommendationForProfile(
  recommendations: HealthRecommendations,
  profile: SensitivityProfile,
): string {
  switch (profile) {
    case 'athletes':
      return (
        recommendations.athletes ||
        recommendations.generalPopulation ||
        'Monitor breathing comfort during sustained cardio outdoors.'
      );
    case 'children_elderly':
      return (
        recommendations.children ||
        recommendations.elderly ||
        recommendations.generalPopulation ||
        'Prefer shaded, low-traffic routes for outdoor walks.'
      );
    case 'respiratory':
      return (
        recommendations.lungDiseasePopulation ||
        recommendations.generalPopulation ||
        'Keep windows closed during pollution peaks and follow your clinician care plan.'
      );
    case 'heart_condition':
      return (
        recommendations.heartDiseasePopulation ||
        recommendations.generalPopulation ||
        'Avoid strenuous outdoor exertion near high-traffic corridors.'
      );
    case 'pregnant':
      return (
        recommendations.pregnantWomen ||
        recommendations.generalPopulation ||
        'Minimize prolonged exposure to particulate and traffic emissions.'
      );
    case 'general':
    default:
      return (
        recommendations.generalPopulation ||
        'Check hourly air quality updates before planning extended outdoor time.'
      );
  }
}

export interface PollutantGuidelineCheck {
  guidelineValue: number;
  unitLabel: string;
  ratio: number;
  percentOfGuideline: number;
  statusLabel: 'Within Guideline' | 'Elevated' | 'High';
}

const WHO_GUIDELINES: Record<string, { value: number; unitLabel: string }> = {
  pm25: { value: 15, unitLabel: 'µg/m³ (WHO 24h)' },
  pm10: { value: 45, unitLabel: 'µg/m³ (WHO 24h)' },
  o3: { value: 100, unitLabel: 'ppb / µg/m³ ref' },
  no2: { value: 25, unitLabel: 'ppb / µg/m³ ref' },
  so2: { value: 40, unitLabel: 'ppb / µg/m³ ref' },
  co: { value: 4000, unitLabel: 'ppb (WHO 24h)' },
};

export function computePollutantGuidelineRatio(
  code: string,
  value: number,
): PollutantGuidelineCheck {
  const normalizedCode = code.toLowerCase();
  const guideline = WHO_GUIDELINES[normalizedCode] ?? {
    value: 100,
    unitLabel: 'reference limit',
  };
  const safeVal = Number.isFinite(value) && value > 0 ? value : 0;
  const ratio = safeVal / guideline.value;
  const percentOfGuideline = Math.round(ratio * 100);

  let statusLabel: PollutantGuidelineCheck['statusLabel'] = 'Within Guideline';
  if (ratio > 1.5) {
    statusLabel = 'High';
  } else if (ratio > 0.8) {
    statusLabel = 'Elevated';
  }

  return {
    guidelineValue: guideline.value,
    unitLabel: guideline.unitLabel,
    ratio: Number(ratio.toFixed(2)),
    percentOfGuideline,
    statusLabel,
  };
}

export interface InhalationImpactEstimate {
  outdoorInhaledUg: number;
  indoorFilteredUg: number;
  n95ProtectedUg: number;
  equivalentCigaretteFraction: number;
  ventilationLitersPerMin: number;
}

/**
 * Estimates microgram PM2.5 inhalation dose for a given duration and activity intensity.
 */
export function calculateInhalationImpact(
  pm25ConcentrationUgM3: number,
  durationMinutes: number,
  intensity: ActivityIntensity,
): InhalationImpactEstimate {
  const safePm25 = Math.max(0, Number.isFinite(pm25ConcentrationUgM3) ? pm25ConcentrationUgM3 : 0);
  const safeMinutes = Math.max(0, Math.min(1440, Number.isFinite(durationMinutes) ? durationMinutes : 0));

  const ventilationLitersPerMin =
    intensity === 'vigorous_run' ? 55 : intensity === 'moderate_walk' ? 22 : 8;

  const cubicMetersBreathed = (ventilationLitersPerMin * safeMinutes) / 1000;
  const outdoorInhaledUg = Number((safePm25 * cubicMetersBreathed).toFixed(1));
  const indoorFilteredUg = Number((outdoorInhaledUg * 0.45).toFixed(1));
  const n95ProtectedUg = Number((outdoorInhaledUg * 0.12).toFixed(1));
  // Reference heuristic: ~22 µg/m³ daily average ≈ 1 cigarette/day (~440 µg inhaled)
  const equivalentCigaretteFraction = Number((outdoorInhaledUg / 440).toFixed(2));

  return {
    outdoorInhaledUg,
    indoorFilteredUg,
    n95ProtectedUg,
    equivalentCigaretteFraction,
    ventilationLitersPerMin,
  };
}

export interface OutdoorWindowSummary {
  bestWindowLabel: string;
  bestWindowScore: number;
  peakRiskLabel: string;
  peakRiskScore: number;
  standardUsed: AqiStandard;
}

/**
 * Scores hourly forecast points to locate the cleanest 2-hour outdoor window and peak pollution hour.
 * Respects UAQI (higher = cleaner) vs US EPA (lower = cleaner) directionality.
 */
export function findBestOutdoorWindows(
  hourlyForecasts: HourlyForecastPoint[],
  preferredStandard: AqiStandard,
): OutdoorWindowSummary {
  const firstForecast = hourlyForecasts[0];
  if (!firstForecast) {
    return {
      bestWindowLabel: 'No hourly forecast loaded yet',
      bestWindowScore: 0,
      peakRiskLabel: 'Unavailable',
      peakRiskScore: 0,
      standardUsed: preferredStandard,
    };
  }

  const firstSelection = selectPrimaryIndex(
    firstForecast.indexes ?? [],
    preferredStandard,
  );
  const standardUsed = firstSelection.matchedStandard;
  const higherIsCleaner = standardUsed === 'uaqi';

  const scored = hourlyForecasts.slice(0, 48).map((pt) => {
    const { index } = selectPrimaryIndex(pt.indexes ?? [], standardUsed);
    return {
      dateTime: pt.dateTime,
      aqi: index.aqi,
    };
  });

  const firstScored = scored[0];
  if (!firstScored) {
    return {
      bestWindowLabel: 'No hourly forecast loaded yet',
      bestWindowScore: 0,
      peakRiskLabel: 'Unavailable',
      peakRiskScore: 0,
      standardUsed,
    };
  }

  let bestStartIdx = 0;
  let bestAvg = higherIsCleaner ? -Infinity : Infinity;

  if (scored.length >= 2) {
    for (let i = 0; i < scored.length - 1; i++) {
      const curr = scored[i];
      const next = scored[i + 1];
      if (!curr || !next) continue;
      const avg = (curr.aqi + next.aqi) / 2;
      if (higherIsCleaner ? avg > bestAvg : avg < bestAvg) {
        bestAvg = avg;
        bestStartIdx = i;
      }
    }
  } else {
    bestAvg = firstScored.aqi;
  }

  let peakIdx = 0;
  let peakVal = higherIsCleaner ? Infinity : -Infinity;
  for (let i = 0; i < scored.length; i++) {
    const point = scored[i];
    if (!point) continue;
    if (higherIsCleaner ? point.aqi < peakVal : point.aqi > peakVal) {
      peakVal = point.aqi;
      peakIdx = i;
    }
  }

  const bestStartPoint = scored[bestStartIdx] ?? firstScored;
  const bestEndPoint = scored[Math.min(bestStartIdx + 1, scored.length - 1)] ?? bestStartPoint;
  const peakPoint = scored[peakIdx] ?? firstScored;

  const startLabel = formatShortHour(bestStartPoint.dateTime);
  const endHourDate = new Date(
    new Date(bestEndPoint.dateTime).getTime() + 3600_000,
  ).toISOString();
  const endLabel = formatShortHour(endHourDate);

  return {
    bestWindowLabel: `${startLabel} – ${endLabel}`,
    bestWindowScore: Math.round(bestAvg),
    peakRiskLabel: formatShortHour(peakPoint.dateTime),
    peakRiskScore: Math.round(peakVal),
    standardUsed,
  };
}

export function formatShortHour(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString('en-US', {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatFullTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

export function hasMeasuredPm25(snapshot: AirQualitySnapshot | null): boolean {
  if (!snapshot) return false;
  return snapshot.pollutants.some(
    (p) =>
      p.code.toLowerCase() === 'pm25' &&
      typeof p.concentration?.value === 'number',
  );
}

export function extractPm25Value(snapshot: AirQualitySnapshot | null): number {
  if (!snapshot) return 0;
  const pm25 = snapshot.pollutants.find((p) => p.code.toLowerCase() === 'pm25');
  return pm25?.concentration?.value ?? 12;
}

/**
 * Checks whether two latitude/longitude pairs fall within a symmetric degree threshold.
 */
export function isNearCoordinates(
  latA: number,
  lngA: number,
  latB: number,
  lngB: number,
  thresholdDegrees: number,
): boolean {
  return (
    Math.abs(latA - latB) < thresholdDegrees &&
    Math.abs(lngA - lngB) < thresholdDegrees
  );
}

