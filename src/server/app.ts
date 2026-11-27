import express from 'express';
import type { Express, NextFunction, Request, Response } from 'express';
import { isRecord } from '../shared/errorUtils.ts';
import {
  airQualityLookupRequestSchema,
  assistantChatRequestSchema,
  dailyPlanRequestSchema,
  geocodeQuerySchema,
  tileParamsSchema,
} from '../shared/validation.ts';
import { createAirQualityService } from './airQualityService.ts';
import { createGeminiService, GeminiServiceError } from './geminiService.ts';
import { createRateLimiter } from './rateLimit.ts';
import { summarizeErrorForLog } from './security.ts';
import { createSolarUvService } from './solarUvService.ts';

export interface AppDependencies {
  airQualityService?: ReturnType<typeof createAirQualityService>;
  solarUvService?: ReturnType<typeof createSolarUvService>;
  geminiService?: ReturnType<typeof createGeminiService>;
}

type ParsedCoordinates = {
  latitude: number;
  longitude: number;
  label?: string;
};

function asyncRoute(
  handler: (req: Request, res: Response) => Promise<void>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}

function getHttpBodyErrorMeta(err: unknown): { status?: number; type?: string } {
  if (!isRecord(err)) return {};
  return {
    status: typeof err.status === 'number' ? err.status : undefined,
    type: typeof err.type === 'string' ? err.type : undefined,
  };
}

function parseCoordinatesBody(
  req: Request,
  res: Response,
  errorMessage: string,
): ParsedCoordinates | null {
  const parsed = airQualityLookupRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: errorMessage,
      details: parsed.error.issues.map((i) => i.message),
    });
    return null;
  }
  return parsed.data;
}

function handleGeminiRouteError(
  res: Response,
  routeTag: string,
  err: unknown,
  fallbackMessage: string,
): void {
  if (res.writableEnded || res.destroyed) {
    return;
  }
  if (err instanceof GeminiServiceError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  console.error(`${routeTag} unexpected error:`, summarizeErrorForLog(err));
  res.status(500).json({ error: fallbackMessage });
}

async function runGeminiRoute<T>(
  res: Response,
  routeTag: string,
  fallbackMessage: string,
  execute: (signal: AbortSignal) => Promise<T>,
): Promise<void> {
  const controller = new AbortController();
  const handleClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on('close', handleClose);

  try {
    const data = await execute(controller.signal);
    if (!res.writableEnded && !res.destroyed) {
      res.json(data);
    }
  } catch (err) {
    handleGeminiRouteError(res, routeTag, err, fallbackMessage);
  } finally {
    res.off('close', handleClose);
  }
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();
  const airQualityService = deps.airQualityService ?? createAirQualityService();
  const solarUvService = deps.solarUvService ?? createSolarUvService();
  const geminiService = deps.geminiService ?? createGeminiService();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Defensive security headers compatible with AI Studio iframe embedding
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(self)');
    next();
  });

  const standardLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 90,
    keyPrefix: 'std',
  });
  const aiLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 25,
    keyPrefix: 'ai',
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      capabilities: {
        geminiConfigured: Boolean(
          process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
        ),
        mapsRestConfigured: Boolean(
          process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY,
        ),
      },
      cache: {
        ...airQualityService.getCacheStats(),
        ...solarUvService.getCacheStats(),
        ...geminiService.getCacheStats(),
      },
    });
  });

  app.post(
    '/api/air-quality/current',
    standardLimiter,
    asyncRoute(async (req, res) => {
      const coords = parseCoordinatesBody(req, res, 'Invalid location coordinates.');
      if (!coords) return;

      const result = await airQualityService.getCurrentAirQuality(
        coords.latitude,
        coords.longitude,
        coords.label,
      );
      res.json(result);
    }),
  );

  app.post(
    '/api/air-quality/forecast',
    standardLimiter,
    asyncRoute(async (req, res) => {
      const coords = parseCoordinatesBody(
        req,
        res,
        'Invalid location coordinates for forecast.',
      );
      if (!coords) return;

      const result = await airQualityService.getForecast(
        coords.latitude,
        coords.longitude,
      );
      res.json(result);
    }),
  );

  app.post(
    '/api/air-quality/history',
    standardLimiter,
    asyncRoute(async (req, res) => {
      const coords = parseCoordinatesBody(
        req,
        res,
        'Invalid location coordinates for history.',
      );
      if (!coords) return;

      const result = await airQualityService.getHistory(coords.latitude, coords.longitude);
      res.json(result);
    }),
  );

  app.post(
    '/api/environment/solar-uv',
    standardLimiter,
    asyncRoute(async (req, res) => {
      const coords = parseCoordinatesBody(
        req,
        res,
        'Invalid location coordinates for Solar & UV telemetry.',
      );
      if (!coords) return;

      const result = await solarUvService.getSolarUvTelemetry(
        coords.latitude,
        coords.longitude,
      );
      res.json(result);
    }),
  );

  app.get(
    '/api/air-quality/tiles/:mapType/:z/:x/:y',
    standardLimiter,
    asyncRoute(async (req, res) => {
      const parsed = tileParamsSchema.safeParse(req.params);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid heatmap tile parameters.' });
        return;
      }

      const { mapType, z, x, y } = parsed.data;
      const tile = await airQualityService.fetchHeatmapTile(mapType, z, x, y);
      if (!tile.buffer) {
        res.status(tile.status).json({
          error: 'Heatmap tile unavailable.',
          quotaExceeded: tile.quotaExceeded,
        });
        return;
      }

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=900');
      res.send(tile.buffer);
    }),
  );

  app.post(
    '/api/geocode',
    standardLimiter,
    asyncRoute(async (req, res) => {
      const parsed = geocodeQuerySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Please enter a valid city, neighborhood, or street address (at least 2 characters).',
        });
        return;
      }

      const { result, quotaExceeded } = await airQualityService.geocodeAddress(
        parsed.data.query,
      );
      if (!result) {
        res.status(404).json({
          error: 'Location not found. Try a broader city or postal code.',
          quotaExceeded,
        });
        return;
      }
      res.json({ result, quotaExceeded });
    }),
  );

  app.post(
    '/api/geocode/reverse',
    standardLimiter,
    asyncRoute(async (req, res) => {
      const parsed = airQualityLookupRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid coordinates for reverse geocoding.' });
        return;
      }

      const { result, quotaExceeded } = await airQualityService.reverseGeocode(
        parsed.data.latitude,
        parsed.data.longitude,
      );
      res.json({ result, quotaExceeded });
    }),
  );

  app.post(
    '/api/gemini/plan',
    aiLimiter,
    asyncRoute(async (req, res) => {
      const parsed = dailyPlanRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid daily plan request payload.',
          details: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      await runGeminiRoute(
        res,
        '[api/gemini/plan]',
        'Unexpected error generating daily plan.',
        (signal) => geminiService.generateDailyPlan(parsed.data, { signal }),
      );
    }),
  );

  app.post(
    '/api/gemini/chat',
    aiLimiter,
    asyncRoute(async (req, res) => {
      const parsed = assistantChatRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid chat message or telemetry context.',
          details: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      await runGeminiRoute(
        res,
        '[api/gemini/chat]',
        'Unexpected error generating assistant reply.',
        (signal) => geminiService.chatWithAssistant(parsed.data, { signal }),
      );
    }),
  );

  // Sanitized JSON error handler (prevents default HTML error/stack responses on bad JSON or unexpected failures)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent || res.writableEnded) {
      return;
    }
    const { status, type } = getHttpBodyErrorMeta(err);
    if (type === 'entity.parse.failed' || status === 400) {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    if (type === 'entity.too.large' || status === 413) {
      res.status(413).json({ error: 'Request payload exceeds maximum allowed size.' });
      return;
    }
    console.error('[api] unhandled server error:', summarizeErrorForLog(err));
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
