/**
 * Inhalation Impact & Respiratory Exposure Calculation Utilities
 * 
 * Computes estimated microgram PM2.5 inhalation dosage based on physical exertion,
 * minute ventilation volumes, and protective intervention (HEPA filtration, N95 masks).
 * Reference: World Health Organization (WHO) Global Air Quality Guidelines.
 */

export type ActivityIntensity = 'rest' | 'moderate_walk' | 'vigorous_run';

export interface InhalationImpactEstimate {
  readonly outdoorInhaledUg: number;
  readonly indoorFilteredUg: number;
  readonly n95ProtectedUg: number;
  readonly equivalentCigaretteFraction: number;
  readonly ventilationLitersPerMin: number;
}

export interface PollutantGuidelineCheck {
  readonly guidelineValue: number;
  readonly unitLabel: string;
  readonly ratio: number;
  readonly percentOfGuideline: number;
  readonly statusLabel: 'Within Guideline' | 'Elevated' | 'High';
}

const WHO_GUIDELINES: Readonly<Record<string, { value: number; unitLabel: string }>> = {
  pm25: { value: 15, unitLabel: 'µg/m³ (WHO 24h)' },
  pm10: { value: 45, unitLabel: 'µg/m³ (WHO 24h)' },
  o3: { value: 100, unitLabel: 'ppb (WHO 8h)' },
  no2: { value: 25, unitLabel: 'ppb (WHO 24h)' },
  so2: { value: 40, unitLabel: 'ppb (WHO 24h)' },
  co: { value: 4000, unitLabel: 'ppb (WHO 24h)' },
};

/**
 * Calculates personal PM2.5 inhalation mass in micrograms across activity intensity.
 * 
 * @param pm25ConcentrationUgM3 - Ambient PM2.5 concentration in micrograms per cubic meter.
 * @param durationMinutes - Exposure duration in minutes (bounded 0 to 1440).
 * @param intensity - Physical activity level determining minute ventilation rate.
 * @returns InhalationImpactEstimate with outdoor, indoor filtered, and N95 protected doses.
 */
export function calculateInhalationImpact(
  pm25ConcentrationUgM3: number,
  durationMinutes: number,
  intensity: ActivityIntensity,
): InhalationImpactEstimate {
  const safePm25 = Math.max(0, Number.isFinite(pm25ConcentrationUgM3) ? pm25ConcentrationUgM3 : 0);
  const safeMinutes = Math.max(0, Math.min(1440, Number.isFinite(durationMinutes) ? durationMinutes : 0));

  // Ventilation rates in liters per minute (human physiology averages)
  const ventilationLitersPerMin =
    intensity === 'vigorous_run' ? 55 : intensity === 'moderate_walk' ? 22 : 8;

  // Convert L/min to m³ over the duration (1 m³ = 1000 L)
  const cubicMetersBreathed = (ventilationLitersPerMin * safeMinutes) / 1000;
  const outdoorInhaledUg = Number((safePm25 * cubicMetersBreathed).toFixed(1));

  // Indoor HEPA filtration reduces indoor PM2.5 by ~55% (45% penetration)
  const indoorFilteredUg = Number((outdoorInhaledUg * 0.45).toFixed(1));

  // Properly fitted N95 respirator filters ~88-95% (12% baseline penetration conservative estimate)
  const n95ProtectedUg = Number((outdoorInhaledUg * 0.12).toFixed(1));

  // Reference heuristic: ~22 µg/m³ 24h exposure ≈ 1 cigarette equivalent (~440 µg inhaled)
  const equivalentCigaretteFraction = Number((outdoorInhaledUg / 440).toFixed(2));

  return {
    outdoorInhaledUg,
    indoorFilteredUg,
    n95ProtectedUg,
    equivalentCigaretteFraction,
    ventilationLitersPerMin,
  };
}

/**
 * Compares a measured pollutant concentration against WHO guideline thresholds.
 * 
 * @param code - Pollutant identifier (e.g., 'pm25', 'pm10', 'no2', 'o3').
 * @param value - Measured numerical concentration.
 * @returns Status ratio, percentage of reference threshold, and categorical evaluation.
 */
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
