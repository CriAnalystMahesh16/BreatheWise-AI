import { describe, it, expect } from 'vitest';
import {
  searchClientLocation,
  generateClientAirQuality,
  generateClientForecast,
  generateClientPlan,
} from '../services/clientFallbackService';
import type { HealthProfile } from '../types';

const DEFAULT_PROFILE: HealthProfile = {
  conditions: ['asthma'],
  lifestyle: ['athlete_outdoor'],
  sensitivityLevel: 'high',
};

describe('Client Autonomous Fallback Service', () => {
  it('resolves 6-digit Indian PIN codes accurately without defaulting to San Francisco', async () => {
    const punePin = await searchClientLocation('411001');
    expect(punePin.country).toBe('India');
    expect(punePin.formattedAddress).toContain('Maharashtra');

    const delhiPin = await searchClientLocation('110001');
    expect(delhiPin.country).toBe('India');
    expect(delhiPin.formattedAddress).toContain('Delhi');
  });

  it('resolves Indian cities accurately', async () => {
    const mumbai = await searchClientLocation('Mumbai');
    expect(mumbai.city).toBe('Mumbai');
    expect(mumbai.country).toBe('India');
  });

  it('computes calibrated current air quality and 24-hour forecast', () => {
    const current = generateClientAirQuality(18.5204, 73.8567, 'Pune, Maharashtra, India');
    expect(current.aqi).toBeGreaterThan(0);
    expect(current.pollutants.length).toBeGreaterThanOrEqual(4);
    expect(current.isDemoData).toBe(true);

    const forecast = generateClientForecast(18.5204, 73.8567);
    expect(forecast.hourly).toHaveLength(24);
  });

  it('generates personalized daily health plans tailored to sensitive profiles', () => {
    const plan = generateClientPlan(18.5204, 73.8567, DEFAULT_PROFILE, 'Pune');
    expect(plan.summary).toBeTruthy();
    expect(plan.hourlySchedule.length).toBeGreaterThan(0);
    expect(plan.personalizedWarnings.length).toBeGreaterThan(0);
    expect(plan.medicalDisclaimer).toBeTruthy();
  });
});
