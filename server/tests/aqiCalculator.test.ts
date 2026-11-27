import { describe, it, expect } from 'vitest';
import { getAQICategory, getAQIMeta, formatPollutantName } from '../src/utils/aqiCalculator.js';

describe('AQI Calculator and Categorizer', () => {
  it('correctly categorizes all AQI ranges', () => {
    expect(getAQICategory(0)).toBe('GOOD');
    expect(getAQICategory(35)).toBe('GOOD');
    expect(getAQICategory(50)).toBe('GOOD');

    expect(getAQICategory(51)).toBe('MODERATE');
    expect(getAQICategory(85)).toBe('MODERATE');
    expect(getAQICategory(100)).toBe('MODERATE');

    expect(getAQICategory(101)).toBe('UNHEALTHY_SENSITIVE');
    expect(getAQICategory(135)).toBe('UNHEALTHY_SENSITIVE');
    expect(getAQICategory(150)).toBe('UNHEALTHY_SENSITIVE');

    expect(getAQICategory(151)).toBe('UNHEALTHY');
    expect(getAQICategory(180)).toBe('UNHEALTHY');
    expect(getAQICategory(200)).toBe('UNHEALTHY');

    expect(getAQICategory(201)).toBe('VERY_UNHEALTHY');
    expect(getAQICategory(250)).toBe('VERY_UNHEALTHY');
    expect(getAQICategory(300)).toBe('VERY_UNHEALTHY');

    expect(getAQICategory(301)).toBe('HAZARDOUS');
    expect(getAQICategory(450)).toBe('HAZARDOUS');
  });

  it('provides accessible metadata with WCAG-compliant attributes', () => {
    const goodMeta = getAQIMeta(40);
    expect(goodMeta.displayName).toContain('Good');
    expect(goodMeta.accessibleSummary).toContain('Air Quality Index is 40');
    expect(goodMeta.badgeTextColor).toBe('#FFFFFF');

    const hazardousMeta = getAQIMeta(350);
    expect(hazardousMeta.displayName).toBe('Hazardous');
    expect(hazardousMeta.accessibleSummary).toContain('Hazardous');
    expect(hazardousMeta.colorHex).toBe('#991B1B');
  });

  it('formats pollutant codes into human-readable labels', () => {
    expect(formatPollutantName('pm25')).toContain('PM2.5');
    expect(formatPollutantName('pm10')).toContain('PM10');
    expect(formatPollutantName('o3')).toContain('Ozone');
    expect(formatPollutantName('no2')).toContain('Nitrogen Dioxide');
    expect(formatPollutantName('co')).toContain('Carbon Monoxide');
    expect(formatPollutantName('so2')).toContain('Sulfur Dioxide');
    expect(formatPollutantName('custom')).toBe('CUSTOM');
  });
});
