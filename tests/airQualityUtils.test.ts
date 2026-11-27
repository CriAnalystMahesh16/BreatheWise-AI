import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateInhalationImpact,
  classifyAqi,
  classifyUvIndex,
  computePollutantGuidelineRatio,
  findBestOutdoorWindows,
  getHealthRecommendationForProfile,
  selectPrimaryIndex,
} from '../src/shared/airQualityUtils.ts';
import type { HourlyForecastPoint } from '../src/shared/types.ts';

describe('airQualityUtils', () => {
  it('classifies Universal AQI (higher is cleaner) with explicit text labels and symbols', () => {
    const excellent = classifyAqi(88, 'uaqi');
    assert.equal(excellent.tier, 'good');
    assert.equal(excellent.shortTag, 'EXCELLENT');
    assert.equal(excellent.accessibleSymbol, 'Check');

    const poor = classifyAqi(12, 'uaqi');
    assert.equal(poor.tier, 'hazardous');
    assert.equal(poor.shortTag, 'POOR');
    assert.equal(poor.accessibleSymbol, 'ShieldAlert');
  });

  it('classifies US EPA AQI (lower is cleaner) across thresholds', () => {
    assert.equal(classifyAqi(35, 'usa_epa').shortTag, 'GOOD');
    assert.equal(classifyAqi(85, 'usa_epa').shortTag, 'MODERATE');
    assert.equal(classifyAqi(125, 'usa_epa').shortTag, 'SENSITIVE');
    assert.equal(classifyAqi(175, 'usa_epa').shortTag, 'UNHEALTHY');
    assert.equal(classifyAqi(240, 'usa_epa').shortTag, 'VERY UNHEALTHY');
    assert.equal(classifyAqi(340, 'usa_epa').shortTag, 'HAZARDOUS');
  });

  it('selects preferred index and falls back gracefully when absent', () => {
    const indexes = [
      {
        code: 'uaqi',
        displayName: 'Universal AQI',
        aqi: 74,
        aqiDisplay: '74',
        category: 'Good air quality',
      },
    ];
    const selected = selectPrimaryIndex(indexes, 'usa_epa');
    assert.equal(selected.matchedStandard, 'uaqi');
    assert.equal(selected.index.aqi, 74);
  });

  it('computes WHO pollutant guideline ratios and non-color status labels', () => {
    const clean = computePollutantGuidelineRatio('pm25', 9);
    assert.equal(clean.statusLabel, 'Within Guideline');
    assert.equal(clean.percentOfGuideline, 60);

    const elevated = computePollutantGuidelineRatio('pm25', 14);
    assert.equal(elevated.statusLabel, 'Elevated');

    const high = computePollutantGuidelineRatio('pm25', 30);
    assert.equal(high.statusLabel, 'High');
    assert.equal(high.ratio, 2);
  });

  it('calculates PM2.5 inhalation impact across activity intensities and filtration', () => {
    const rest = calculateInhalationImpact(20, 60, 'rest');
    const run = calculateInhalationImpact(20, 60, 'vigorous_run');

    assert.ok(run.outdoorInhaledUg > rest.outdoorInhaledUg);
    assert.ok(run.indoorFilteredUg < run.outdoorInhaledUg);
    assert.ok(run.n95ProtectedUg < run.indoorFilteredUg);
    assert.equal(run.ventilationLitersPerMin, 55);
  });

  it('finds cleanest 2-hour window and peak risk hour for both UAQI and US EPA', () => {
    const hourly: HourlyForecastPoint[] = [
      {
        dateTime: '2026-11-18T10:00:00Z',
        indexes: [
          { code: 'uaqi', displayName: 'UAQI', aqi: 60, aqiDisplay: '60', category: 'Good' },
          { code: 'usa_epa', displayName: 'EPA', aqi: 65, aqiDisplay: '65', category: 'Moderate' },
        ],
      },
      {
        dateTime: '2026-11-18T11:00:00Z',
        indexes: [
          { code: 'uaqi', displayName: 'UAQI', aqi: 86, aqiDisplay: '86', category: 'Excellent' },
          { code: 'usa_epa', displayName: 'EPA', aqi: 24, aqiDisplay: '24', category: 'Good' },
        ],
      },
      {
        dateTime: '2026-11-18T12:00:00Z',
        indexes: [
          { code: 'uaqi', displayName: 'UAQI', aqi: 88, aqiDisplay: '88', category: 'Excellent' },
          { code: 'usa_epa', displayName: 'EPA', aqi: 22, aqiDisplay: '22', category: 'Good' },
        ],
      },
      {
        dateTime: '2026-11-18T13:00:00Z',
        indexes: [
          { code: 'uaqi', displayName: 'UAQI', aqi: 38, aqiDisplay: '38', category: 'Low' },
          { code: 'usa_epa', displayName: 'EPA', aqi: 130, aqiDisplay: '130', category: 'Sensitive' },
        ],
      },
    ];

    const uaqiWin = findBestOutdoorWindows(hourly, 'uaqi');
    assert.equal(uaqiWin.bestWindowScore, 87);
    assert.equal(uaqiWin.peakRiskScore, 38);

    const epaWin = findBestOutdoorWindows(hourly, 'usa_epa');
    assert.equal(epaWin.bestWindowScore, 23);
    assert.equal(epaWin.peakRiskScore, 130);

    const empty = findBestOutdoorWindows([], 'uaqi');
    assert.equal(empty.bestWindowScore, 0);
  });

  it('returns targeted health recommendation for sensitivity profiles', () => {
    const rec = getHealthRecommendationForProfile(
      {
        generalPopulation: 'General advice',
        athletes: 'Athlete advice',
        lungDiseasePopulation: 'Respiratory advice',
      },
      'respiratory',
    );
    assert.equal(rec, 'Respiratory advice');
  });

  it('classifies WHO UV Index values across Low to Extreme tiers', () => {
    assert.equal(classifyUvIndex(0).riskLabel, 'Low');
    assert.equal(classifyUvIndex(2).riskLabel, 'Low');
    assert.equal(classifyUvIndex(4).riskLabel, 'Moderate');
    assert.equal(classifyUvIndex(7).riskLabel, 'High');
    assert.equal(classifyUvIndex(9).riskLabel, 'Very High');
    assert.equal(classifyUvIndex(12).riskLabel, 'Extreme');
    assert.equal(classifyUvIndex(Number.NaN).riskLabel, 'Low');
  });
});
