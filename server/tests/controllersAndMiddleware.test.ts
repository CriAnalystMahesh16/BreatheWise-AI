import { describe, it, expect, vi } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { AirQualityController } from '../src/controllers/airQualityController.js';
import { GeocodeController } from '../src/controllers/geocodeController.js';
import { GeminiController } from '../src/controllers/geminiController.js';
import { HealthController } from '../src/controllers/healthController.js';
import { errorHandler, notFoundHandler } from '../src/middleware/errorHandler.js';
import { validateQuery, validateBody } from '../src/middleware/validateRequest.js';
import { locationQuerySchema, geocodeSearchSchema, dailyPlanRequestSchema } from '../src/utils/sanitizer.js';

function createMockRes() {
  const res: Partial<Response> = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res as Response & { status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> };
}

describe('Controllers and Middleware Integration Tests', () => {
  describe('HealthController', () => {
    it('returns 200 OK with system status and integrations', () => {
      const req = {} as Request;
      const res = createMockRes();

      HealthController.getHealth(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalled();
      const body = res.json.mock.calls[0]![0];
      expect(body.success).toBe(true);
      expect(body.data.status).toBe('HEALTHY');
      expect(body.data.service).toContain('BreatheWise');
      expect(body.data.integrations).toHaveProperty('googleAirQualityApi');
    });
  });

  describe('AirQualityController', () => {
    it('getCurrent returns 200 with air quality payload for valid coordinates', async () => {
      const req = {
        query: { latitude: '37.7749', longitude: '-122.4194' }
      } as unknown as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await AirQualityController.getCurrent(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0]![0];
      expect(body.success).toBe(true);
      expect(body.data).toHaveProperty('aqi');
      expect(body.data).toHaveProperty('category');
      expect(body.data).toHaveProperty('pollutants');
      expect(body.data.pollutants.length).toBeGreaterThan(0);
      expect(next).not.toHaveBeenCalled();
    });

    it('getForecast returns 200 with 24-hour projection', async () => {
      const req = {
        query: { latitude: '40.7128', longitude: '-74.0060' }
      } as unknown as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await AirQualityController.getForecast(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0]![0];
      expect(body.success).toBe(true);
      expect(body.data.hourly.length).toBeGreaterThanOrEqual(12);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('GeocodeController', () => {
    it('search resolves query to geographic coordinates', async () => {
      const req = {
        query: { query: 'San Francisco' }
      } as unknown as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await GeocodeController.search(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0]![0];
      expect(body.success).toBe(true);
      expect(body.data.latitude).toBeCloseTo(37.77, 1);
      expect(body.data.longitude).toBeCloseTo(-122.41, 1);
    });

    it('reverse converts coordinates to address', async () => {
      const req = {
        query: { latitude: '51.5074', longitude: '-0.1278' }
      } as unknown as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await GeocodeController.reverse(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0]![0];
      expect(body.success).toBe(true);
      expect(body.data.formattedAddress).toContain('London');
    });
  });

  describe('GeminiController', () => {
    it('generateDailyPlan returns structured personalized schedule', async () => {
      const req = {
        body: {
          latitude: 37.7749,
          longitude: -122.4194,
          profile: {
            conditions: ['asthma'],
            lifestyle: ['athlete_outdoor'],
            sensitivityLevel: 'high'
          }
        }
      } as unknown as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await GeminiController.generateDailyPlan(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0]![0];
      expect(body.success).toBe(true);
      expect(body.data).toHaveProperty('hourlySchedule');
      expect(body.data).toHaveProperty('riskLevel');
      expect(body.data).toHaveProperty('medicalDisclaimer');
    });

    it('chat handles user consultation safely', async () => {
      const req = {
        body: {
          message: 'Can I exercise outdoors today?',
          history: [],
          context: { aqi: 40, locationName: 'SF' }
        }
      } as unknown as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await GeminiController.chat(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0]![0];
      expect(body.success).toBe(true);
      expect(body.data.hasEmergencyWarning).toBe(false);
      expect(body.data.reply).toContain('air quality');
    });

    it('chat escalates emergency symptoms immediately', async () => {
      const req = {
        body: {
          message: 'Help, I cannot breathe and my lips are turning blue',
          history: [],
          context: { aqi: 180, locationName: 'Delhi' }
        }
      } as unknown as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      await GeminiController.chat(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0]![0];
      expect(body.data.hasEmergencyWarning).toBe(true);
      expect(body.data.reply).toContain('EMERGENCY WARNING');
    });
  });

  describe('Validation & Error Handling Middleware', () => {
    it('validateQuery blocks invalid parameters with 400', async () => {
      const req = { query: { latitude: '120', longitude: '0' } } as unknown as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      const middleware = validateQuery(locationQuerySchema);
      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      const body = res.json.mock.calls[0]![0];
      expect(body.error.code).toBe('QUERY_VALIDATION_ERROR');
      expect(next).not.toHaveBeenCalled();
    });

    it('validateBody blocks malformed payload with 400', async () => {
      const req = { body: { latitude: 37 } } as unknown as Request; // missing longitude & profile
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      const middleware = validateBody(dailyPlanRequestSchema);
      await middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(next).not.toHaveBeenCalled();
    });

    it('notFoundHandler returns 404 with ROUTE_NOT_FOUND', () => {
      const req = { method: 'GET', originalUrl: '/api/missing' } as Request;
      const res = createMockRes();

      notFoundHandler(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
      const body = res.json.mock.calls[0]![0];
      expect(body.error.code).toBe('ROUTE_NOT_FOUND');
    });

    it('errorHandler formats 500 error cleanly without leaking sensitive stack traces', () => {
      const error = new Error('Test server failure');
      const req = {} as Request;
      const res = createMockRes();
      const next = vi.fn() as NextFunction;

      errorHandler(error, req, res, next);

      expect(res.status).toHaveBeenCalledWith(500);
      const body = res.json.mock.calls[0]![0];
      expect(body.success).toBe(false);
      expect(body.error).toHaveProperty('message');
    });
  });
});
