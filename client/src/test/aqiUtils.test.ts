import { describe, it, expect } from 'vitest';
import { getAQIUIInfo, formatPollutantName } from '../utils/aqiUtils';

describe('Client AQI Utilities', () => {
  it('maps AQI values to accessible UI info objects', () => {
    const good = getAQIUIInfo(30);
    expect(good.category).toBe('GOOD');
    expect(good.title).toBe('Good');
    expect(good.accessibleSummary).toContain('rated Good');

    const moderate = getAQIUIInfo(75);
    expect(moderate.category).toBe('MODERATE');
    expect(moderate.title).toBe('Moderate');

    const sensitive = getAQIUIInfo(125);
    expect(sensitive.category).toBe('UNHEALTHY_SENSITIVE');

    const unhealthy = getAQIUIInfo(175);
    expect(unhealthy.category).toBe('UNHEALTHY');

    const veryUnhealthy = getAQIUIInfo(225);
    expect(veryUnhealthy.category).toBe('VERY_UNHEALTHY');

    const hazardous = getAQIUIInfo(350);
    expect(hazardous.category).toBe('HAZARDOUS');
  });

  it('formats pollutant names with chemical sub-formulas', () => {
    expect(formatPollutantName('pm25').label).toBe('PM2.5');
    expect(formatPollutantName('pm10').label).toBe('PM10');
    expect(formatPollutantName('o3').label).toBe('Ozone');
    expect(formatPollutantName('no2').label).toBe('NO₂');
  });
});
