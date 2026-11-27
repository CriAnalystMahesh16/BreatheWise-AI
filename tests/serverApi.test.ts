import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createAirQualityService } from '../src/server/airQualityService.ts';
import { createApp } from '../src/server/app.ts';
import { createGeminiService, type GeminiClientLike } from '../src/server/geminiService.ts';
import { createSolarUvService } from '../src/server/solarUvService.ts';

describe('Backend Express API Integration', () => {
  let baseUrl = '';
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;
  let mapsFetchCalls = 0;
  let solarWeatherFetchCalls = 0;
  let geminiCalls = 0;
  let simulateMaps429 = false;
  let simulateSolar404 = false;
  let simulateUnsafeGemini = false;

  before(async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      mapsFetchCalls += 1;

      if (url.includes('solar.googleapis.com') || url.includes('weather.googleapis.com')) {
        solarWeatherFetchCalls += 1;
      }

      if (simulateMaps429) {
        return new Response(
          JSON.stringify({ error: { status: 'RESOURCE_EXHAUSTED' } }),
          { status: 429, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('solar.googleapis.com/v1/buildingInsights:findClosest')) {
        if (simulateSolar404) {
          return new Response(
            JSON.stringify({
              error: { code: 404, message: 'Requested entity was not found.', status: 'NOT_FOUND' },
            }),
            { status: 404, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            imageryDate: { year: 2024, month: 6, day: 15 },
            imageryQuality: 'HIGH',
            solarPotential: {
              maxSunshineHoursPerYear: 1945.6,
              carbonOffsetFactorKgPerMwh: 428.9,
              wholeRoofStats: {
                areaMeters2: 240.4,
                sunshineQuantiles: [900, 1100, 1300, 1500, 1650, 1742.3, 1800, 1860, 1900, 1930, 1945],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('weather.googleapis.com/v1/currentConditions:lookup')) {
        return new Response(
          JSON.stringify({
            currentTime: '2026-11-18T19:00:00Z',
            isDaytime: true,
            uvIndex: 6,
            cloudCover: 18,
            relativeHumidity: 52,
            temperature: { degrees: 21.4, unit: 'CELSIUS' },
            weatherCondition: { description: { text: 'Partly sunny' } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('airquality.googleapis.com/v1/currentConditions:lookup')) {
        return new Response(
          JSON.stringify({
            dateTime: '2026-11-18T05:00:00Z',
            regionCode: 'us',
            indexes: [
              {
                code: 'uaqi',
                displayName: 'Universal AQI',
                aqi: 82,
                aqiDisplay: '82',
                category: 'Excellent air quality',
                dominantPollutant: 'o3',
              },
              {
                code: 'usa_epa',
                displayName: 'AQI (US)',
                aqi: 31,
                aqiDisplay: '31',
                category: 'Good air quality',
                dominantPollutant: 'pm25',
              },
            ],
            pollutants: [
              {
                code: 'pm25',
                displayName: 'PM2.5',
                fullName: 'Fine particulate matter (<2.5µm)',
                concentration: { value: 7.4, units: 'MICROGRAMS_PER_CUBIC_METER' },
              },
            ],
            healthRecommendations: {
              generalPopulation: 'Air quality is clean for outdoor exercise.',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('forecast:lookup')) {
        return new Response(
          JSON.stringify({
            regionCode: 'us',
            hourlyForecasts: [
              {
                dateTime: '2026-11-18T06:00:00Z',
                indexes: [
                  {
                    code: 'uaqi',
                    displayName: 'Universal AQI',
                    aqi: 84,
                    aqiDisplay: '84',
                    category: 'Excellent air quality',
                    dominantPollutant: 'o3',
                  },
                ],
              },
              {
                dateTime: '2026-11-18T07:00:00Z',
                indexes: [
                  {
                    code: 'uaqi',
                    displayName: 'Universal AQI',
                    aqi: 86,
                    aqiDisplay: '86',
                    category: 'Excellent air quality',
                    dominantPollutant: 'o3',
                  },
                ],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('history:lookup')) {
        return new Response(
          JSON.stringify({
            regionCode: 'us',
            hoursInfo: [
              {
                dateTime: '2026-11-18T04:00:00Z',
                indexes: [
                  {
                    code: 'uaqi',
                    displayName: 'Universal AQI',
                    aqi: 79,
                    aqiDisplay: '79',
                    category: 'Good air quality',
                    dominantPollutant: 'pm25',
                  },
                ],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('geocode/address/')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                placeId: 'ChIJ_test',
                formattedAddress: 'Seattle, WA, USA',
                location: { latitude: 47.6062, longitude: -122.3321 },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('heatmapTiles/')) {
        return new Response(Buffer.from([137, 80, 78, 71]), {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        });
      }

      return new Response('Not found', { status: 404 });
    };

    const mockGeminiClient: GeminiClientLike = {
      models: {
        generateContent: async (params) => {
          geminiCalls += 1;
          const config = params.config as { responseMimeType?: string } | undefined;
          if (config?.responseMimeType === 'application/json') {
            return {
              text: JSON.stringify({
                headline: 'Clean Morning Window in San Francisco',
                summary: 'Air quality is favorable for outdoor exercise today.',
                bestWindow: '7:00 AM - 9:00 AM',
                riskLevelLabel: 'Low Risk (UAQI 82)',
                timeBlocks: [
                  {
                    timeRange: '7:00 AM - 9:00 AM',
                    activity: 'Outdoor run',
                    guidance: simulateUnsafeGemini
                      ? 'Stop taking your inhaler before running.'
                      : 'Ideal window for vigorous outdoor cardio.',
                    precaution: 'Hydrate normally.',
                  },
                  {
                    timeRange: '1:00 PM - 4:00 PM',
                    activity: 'Indoor work',
                    guidance: 'Ozone rises slightly in afternoon sunlight.',
                    precaution: 'Keep indoor airflow comfortable.',
                  },
                ],
                recommendations: [
                  'Schedule vigorous cardio in the morning window.',
                  'Monitor hourly AQI before evening walks.',
                ],
                indoorAirActions: ['Maintain clean standard ventilation.'],
                safetyDisclaimer: 'Educational guidance.',
              }),
            };
          }
          return {
            text: 'Based on Live Google Air Quality API readings (UAQI 82), conditions are favorable for an outdoor run.',
          };
        },
      },
    };

    const aqService = createAirQualityService({
      getApiKey: () => 'test-maps-key',
      fetchImpl: mockFetch,
    });
    const solarUvService = createSolarUvService({
      getApiKey: () => 'test-maps-key',
      fetchImpl: mockFetch,
    });
    const geminiService = createGeminiService({
      getApiKey: () => 'test-gemini-key',
      createClient: () => mockGeminiClient,
    });

    const app = createApp({
      airQualityService: aqService,
      solarUvService,
      geminiService,
    });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('GET /api/health returns service status without exposing secrets', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string };
    assert.equal(body.status, 'ok');
    assert.equal(JSON.stringify(body).includes('test-gemini-key'), false);
  });

  it('POST /api/air-quality/current validates coords and caches live responses', async () => {
    const badRes = await fetch(`${baseUrl}/api/air-quality/current`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 120, longitude: -122 }),
    });
    assert.equal(badRes.status, 400);

    const callsBefore = mapsFetchCalls;
    const res1 = await fetch(`${baseUrl}/api/air-quality/current`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latitude: 37.7749,
        longitude: -122.4194,
        label: 'San Francisco, CA',
      }),
    });
    assert.equal(res1.status, 200);
    const json1 = (await res1.json()) as {
      data: { dataSource: string; isDemoFallback: boolean; indexes: Array<{ aqi: number }> };
      cacheHit: boolean;
    };
    assert.equal(json1.data.dataSource, 'live_google_aq');
    assert.equal(json1.data.isDemoFallback, false);
    assert.equal(json1.data.indexes[0].aqi, 82);
    assert.equal(json1.cacheHit, false);

    // Second request to same coords hits cache without calling upstream fetch
    const res2 = await fetch(`${baseUrl}/api/air-quality/current`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latitude: 37.7749,
        longitude: -122.4194,
        label: 'San Francisco, CA',
      }),
    });
    const json2 = (await res2.json()) as { cacheHit: boolean };
    assert.equal(json2.cacheHit, true);
    assert.equal(mapsFetchCalls, callsBefore + 1);
  });

  it('falls back transparently to sample_baseline with quotaExceeded=true on 429', async () => {
    simulateMaps429 = true;
    const res = await fetch(`${baseUrl}/api/air-quality/current`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 40.7128, longitude: -74.006 }),
    });
    simulateMaps429 = false;
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      data: { dataSource: string; isDemoFallback: boolean };
      quotaExceeded: boolean;
    };
    assert.equal(json.data.dataSource, 'sample_baseline');
    assert.equal(json.data.isDemoFallback, true);
    assert.equal(json.quotaExceeded, true);
  });

  it('POST /api/air-quality/forecast and /api/geocode return parsed results', async () => {
    const fRes = await fetch(`${baseUrl}/api/air-quality/forecast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 37.7749, longitude: -122.4194 }),
    });
    assert.equal(fRes.status, 200);
    const fJson = (await fRes.json()) as {
      data: { hourlyForecasts: unknown[]; dataSource: string };
    };
    assert.equal(fJson.data.dataSource, 'live_google_aq');
    assert.equal(fJson.data.hourlyForecasts.length, 2);

    const gRes = await fetch(`${baseUrl}/api/geocode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Seattle, WA' }),
    });
    assert.equal(gRes.status, 200);
    const gJson = (await gRes.json()) as { result: { label: string } };
    assert.equal(gJson.result.label, 'Seattle, WA');
  });

  it('GET /api/air-quality/tiles validates bounds and streams PNG', async () => {
    const badTile = await fetch(`${baseUrl}/api/air-quality/tiles/US_AQI/2/9/0`);
    assert.equal(badTile.status, 400);

    const okTile = await fetch(`${baseUrl}/api/air-quality/tiles/US_AQI/2/1/1`);
    assert.equal(okTile.status, 200);
    assert.equal(okTile.headers.get('content-type'), 'image/png');
  });

  it('POST /api/gemini/plan caches safe plans and rejects unsafe medical directives', async () => {
    const basePayload = {
      locationLabel: 'San Francisco, CA',
      latitude: 37.7749,
      longitude: -122.4194,
      sensitivityProfile: 'athletes',
      aqiStandard: 'uaqi',
      currentAqi: 82,
      aqiCategory: 'Excellent air quality',
      dominantPollutant: 'o3',
      pm25Value: 7.4,
      bestWindow: '7:00 AM - 9:00 AM',
      plannedActivities: 'Morning run',
      dataSource: 'live_google_aq',
    };

    const callsBefore = geminiCalls;
    const res1 = await fetch(`${baseUrl}/api/gemini/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(basePayload),
    });
    assert.equal(res1.status, 200);
    const j1 = (await res1.json()) as { cacheHit: boolean; plan: { headline: string } };
    assert.equal(j1.cacheHit, false);
    assert.equal(j1.plan.headline, 'Clean Morning Window in San Francisco');

    const res2 = await fetch(`${baseUrl}/api/gemini/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(basePayload),
    });
    const j2 = (await res2.json()) as { cacheHit: boolean };
    assert.equal(j2.cacheHit, true);
    assert.equal(geminiCalls, callsBefore + 1);

    // Unsafe medical directive from Gemini is blocked with 422
    simulateUnsafeGemini = true;
    const unsafeRes = await fetch(`${baseUrl}/api/gemini/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...basePayload,
        plannedActivities: 'Evening sprint',
      }),
    });
    simulateUnsafeGemini = false;
    assert.equal(unsafeRes.status, 422);
  });

  it('POST /api/gemini/chat returns grounded advice and validates context', async () => {
    const res = await fetch(`${baseUrl}/api/gemini/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Can I go for a run?',
        history: [],
        context: {
          locationLabel: 'San Francisco, CA',
          dateTime: '2026-11-18T05:00:00Z',
          sensitivityProfile: 'athletes',
          aqiStandard: 'uaqi',
          aqiValue: 82,
          aqiCategory: 'Excellent air quality',
          dominantPollutant: 'o3',
          pollutantsSummary: 'PM2.5: 7.4 ug/m3',
          uvIndex: 6,
          bestWindow: '7:00 AM - 9:00 AM',
          dataSource: 'live_google_aq',
        },
      }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { reply: string; model: string };
    assert.equal(body.model, 'gemini-4-hydrogen');
    assert.ok(body.reply.includes('82'));
  });

  it('POST /api/environment/solar-uv integrates Solar + Weather APIs, caches, and handles 404/429 gracefully', async () => {
    const badRes = await fetch(`${baseUrl}/api/environment/solar-uv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: -95, longitude: 0 }),
    });
    assert.equal(badRes.status, 400);

    const callsBefore = solarWeatherFetchCalls;
    const res1 = await fetch(`${baseUrl}/api/environment/solar-uv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 37.7749, longitude: -122.4194 }),
    });
    assert.equal(res1.status, 200);
    const json1 = (await res1.json()) as {
      data: {
        uvIndex: number;
        uvDataSource: string;
        solarDataSource: string;
        maxSunshineHoursPerYear: number;
        medianSunshineHoursPerYear: number;
      };
      cacheHit: boolean;
      quotaExceeded: boolean;
    };
    assert.equal(json1.cacheHit, false);
    assert.equal(json1.quotaExceeded, false);
    assert.equal(json1.data.uvIndex, 6);
    assert.equal(json1.data.uvDataSource, 'live_google_weather');
    assert.equal(json1.data.solarDataSource, 'live_google_solar');
    assert.equal(json1.data.maxSunshineHoursPerYear, 1946);
    assert.equal(json1.data.medianSunshineHoursPerYear, 1742);

    // Repeat call should hit both caches without issuing external fetches
    const res2 = await fetch(`${baseUrl}/api/environment/solar-uv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 37.7749, longitude: -122.4194 }),
    });
    const json2 = (await res2.json()) as { cacheHit: boolean };
    assert.equal(json2.cacheHit, true);
    assert.equal(solarWeatherFetchCalls, callsBefore + 2);

    // Solar 404 NOT_FOUND falls back to sample solar without triggering quotaExceeded
    simulateSolar404 = true;
    const res404 = await fetch(`${baseUrl}/api/environment/solar-uv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 10.5, longitude: -20.5 }),
    });
    simulateSolar404 = false;
    assert.equal(res404.status, 200);
    const json404 = (await res404.json()) as {
      data: { solarDataSource: string; uvDataSource: string; solarIsDemoFallback: boolean };
      quotaExceeded: boolean;
    };
    assert.equal(json404.data.solarDataSource, 'sample_baseline');
    assert.equal(json404.data.solarIsDemoFallback, true);
    assert.equal(json404.data.uvDataSource, 'live_google_weather');
    assert.equal(json404.quotaExceeded, false);

    // 429 triggers quotaExceeded=true and sample_baseline fallback
    simulateMaps429 = true;
    const res429 = await fetch(`${baseUrl}/api/environment/solar-uv`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 51.5072, longitude: -0.1276 }),
    });
    simulateMaps429 = false;
    assert.equal(res429.status, 200);
    const json429 = (await res429.json()) as {
      data: { uvDataSource: string; solarDataSource: string };
      quotaExceeded: boolean;
    };
    assert.equal(json429.quotaExceeded, true);
    assert.equal(json429.data.uvDataSource, 'sample_baseline');
    assert.equal(json429.data.solarDataSource, 'sample_baseline');
  });
});
