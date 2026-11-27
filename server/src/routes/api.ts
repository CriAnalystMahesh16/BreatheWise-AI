import { Router } from 'express';
import { AirQualityController } from '../controllers/airQualityController.js';
import { GeocodeController } from '../controllers/geocodeController.js';
import { GeminiController } from '../controllers/geminiController.js';
import { HealthController } from '../controllers/healthController.js';
import { standardLimiter, aiLimiter } from '../middleware/rateLimiter.js';
import { validateBody, validateQuery } from '../middleware/validateRequest.js';
import {
  locationQuerySchema,
  geocodeSearchSchema,
  dailyPlanRequestSchema,
  chatRequestSchema
} from '../utils/sanitizer.js';

const router = Router();

// Health check & Service status
router.get('/health', HealthController.getHealth);

// Air Quality endpoints (rate-limited)
router.get(
  '/air-quality/current',
  standardLimiter,
  validateQuery(locationQuerySchema),
  AirQualityController.getCurrent
);

router.get(
  '/air-quality/forecast',
  standardLimiter,
  validateQuery(locationQuerySchema),
  AirQualityController.getForecast
);

// Geocoding & Address search
router.get(
  '/geocode/search',
  standardLimiter,
  validateQuery(geocodeSearchSchema),
  GeocodeController.search
);

router.get(
  '/geocode/reverse',
  standardLimiter,
  validateQuery(locationQuerySchema),
  GeocodeController.reverse
);

// Gemini AI endpoints (stricter rate limiter)
router.post(
  '/gemini/daily-plan',
  aiLimiter,
  validateBody(dailyPlanRequestSchema),
  GeminiController.generateDailyPlan
);

router.post(
  '/gemini/chat',
  aiLimiter,
  validateBody(chatRequestSchema),
  GeminiController.chat
);

export default router;
