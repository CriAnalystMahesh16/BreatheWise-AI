import { describe, it, expect, vi, afterEach } from 'vitest';
import { clientApi } from '../api/clientApi';

describe('clientApi Safe JSON & Fallback Resilience', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gracefully falls back when static hosting returns HTML (<!doctype html>) instead of JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: {
          get: () => 'text/html; charset=utf-8',
        },
        text: async () => '<!doctype html><html><body>SPA</body></html>',
      })
    );

    const aqiData = await clientApi.getAirQuality(18.5204, 73.8567, 'Pune, Maharashtra, India');
    expect(aqiData.aqi).toBeGreaterThan(0);
    expect(aqiData.source).toBe('CALIBRATED_FALLBACK_MODEL');
    expect(aqiData.isDemoData).toBe(true);
  });

  it('gracefully falls back when network request rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network offline')));

    const geo = await clientApi.searchLocation('411001');
    expect(geo.country).toBe('India');
    expect(geo.formattedAddress).toContain('Maharashtra');
  });
});
