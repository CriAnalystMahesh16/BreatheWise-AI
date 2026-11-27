import { describe, it, expect } from 'vitest';
import {
  calculateInhalationImpact,
  computePollutantGuidelineRatio,
} from '../utils/exposureCalculator';

describe('Exposure & Inhalation Calculator', () => {
  it('calculates rest, walking, and running PM2.5 inhalation mass correctly', () => {
    const pm25 = 50; // 50 µg/m³
    const minutes = 60; // 1 hour

    const rest = calculateInhalationImpact(pm25, minutes, 'rest');
    // 8 L/min * 60 min = 480 L = 0.48 m³ * 50 µg/m³ = 24.0 µg
    expect(rest.outdoorInhaledUg).toBe(24);
    expect(rest.indoorFilteredUg).toBeCloseTo(10.8, 1);
    expect(rest.n95ProtectedUg).toBeCloseTo(2.9, 1);
    expect(rest.ventilationLitersPerMin).toBe(8);

    const run = calculateInhalationImpact(pm25, minutes, 'vigorous_run');
    // 55 L/min * 60 min = 3300 L = 3.3 m³ * 50 µg/m³ = 165.0 µg
    expect(run.outdoorInhaledUg).toBe(165);
    expect(run.indoorFilteredUg).toBeCloseTo(74.3, 1);
    expect(run.n95ProtectedUg).toBeCloseTo(19.8, 1);
    expect(run.ventilationLitersPerMin).toBe(55);
  });

  it('handles negative or invalid values gracefully', () => {
    const invalid = calculateInhalationImpact(-10, -5, 'rest');
    expect(invalid.outdoorInhaledUg).toBe(0);
    expect(invalid.indoorFilteredUg).toBe(0);
    expect(invalid.n95ProtectedUg).toBe(0);
  });

  it('correctly compares pollutant concentrations to WHO guidelines', () => {
    // WHO PM2.5 24h limit is 15 µg/m³
    const low = computePollutantGuidelineRatio('pm25', 10);
    expect(low.statusLabel).toBe('Within Guideline');
    expect(low.ratio).toBe(0.67);

    const elevated = computePollutantGuidelineRatio('pm25', 20);
    expect(elevated.statusLabel).toBe('Elevated');

    const high = computePollutantGuidelineRatio('pm25', 60);
    expect(high.statusLabel).toBe('High');
  });
});
