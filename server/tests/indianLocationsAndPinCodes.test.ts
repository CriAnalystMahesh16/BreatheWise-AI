import { describe, it, expect } from 'vitest';
import { GoogleGeocodingService } from '../src/services/googleGeocodingService.js';

describe('Indian Locations and PIN Code Geocoding Resolver', () => {
  it('resolves 6-digit Maharashtra Pune PIN code 411001 accurately to India', async () => {
    const res = await GoogleGeocodingService.searchAddress('411001');
    expect(res.country).toBe('India');
    expect(res.formattedAddress).toContain('411001');
    expect(res.latitude).toBeGreaterThan(18.0);
    expect(res.latitude).toBeLessThan(19.0);
    expect(res.longitude).toBeGreaterThan(73.0);
    expect(res.longitude).toBeLessThan(75.0);
  });

  it('resolves 6-digit Delhi PIN code 110001 accurately to Delhi, India', async () => {
    const res = await GoogleGeocodingService.searchAddress('110001');
    expect(res.country).toBe('India');
    expect(res.formattedAddress).toContain('110001');
    expect(res.latitude).toBeGreaterThan(28.0);
    expect(res.latitude).toBeLessThan(29.0);
  });

  it('resolves 6-digit Mumbai PIN code 400001 accurately to Mumbai, India', async () => {
    const res = await GoogleGeocodingService.searchAddress('400001');
    expect(res.country).toBe('India');
    expect(res.formattedAddress).toContain('Mumbai');
    expect(res.latitude).toBeGreaterThan(18.8);
    expect(res.latitude).toBeLessThan(19.5);
  });

  it('resolves 6-digit Bengaluru PIN code 560001 accurately to Bengaluru, India', async () => {
    const res = await GoogleGeocodingService.searchAddress('560001');
    expect(res.country).toBe('India');
    expect(res.formattedAddress).toContain('Bengaluru');
    expect(res.latitude).toBeGreaterThan(12.5);
    expect(res.latitude).toBeLessThan(13.5);
  });

  it('resolves Indian city name "Pune" to Maharashtra, India (NOT San Francisco)', async () => {
    const res = await GoogleGeocodingService.searchAddress('Pune');
    expect(res.city).toBe('Pune');
    expect(res.country).toBe('India');
    expect(res.latitude).toBeCloseTo(18.52, 1);
    expect(res.longitude).toBeCloseTo(73.85, 1);
  });

  it('resolves Indian city name "Mumbai" to Maharashtra, India', async () => {
    const res = await GoogleGeocodingService.searchAddress('Mumbai');
    expect(res.city).toBe('Mumbai');
    expect(res.country).toBe('India');
    expect(res.latitude).toBeCloseTo(19.07, 1);
    expect(res.longitude).toBeCloseTo(72.87, 1);
  });

  it('resolves locality query "Hinjewadi" to Pune, India', async () => {
    const res = await GoogleGeocodingService.searchAddress('Hinjewadi');
    expect(res.city).toBe('Hinjewadi');
    expect(res.country).toBe('India');
    expect(res.latitude).toBeGreaterThan(18.0);
    expect(res.longitude).toBeGreaterThan(73.0);
  });
});
