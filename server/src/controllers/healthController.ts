import { Request, Response } from 'express';
import { config } from '../config/environment.js';
import { globalCache } from '../services/cacheService.js';

export class HealthController {
  public static getHealth(_req: Request, res: Response): void {
    const memory = process.memoryUsage();
    const cacheStats = globalCache.getStats();

    res.status(200).json({
      success: true,
      data: {
        service: 'BreatheWise AI Backend',
        status: 'HEALTHY',
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        integrations: {
          googleAirQualityApi: {
            configured: config.hasGoogleMapsKey,
            mode: config.hasGoogleMapsKey ? 'LIVE_GOOGLE_SERVICE' : 'CALIBRATED_FALLBACK_SIMULATION'
          },
          googleGeocodingApi: {
            configured: config.hasGoogleMapsKey,
            mode: config.hasGoogleMapsKey ? 'LIVE_GOOGLE_SERVICE' : 'OFFLINE_GEO_INDEX'
          },
          geminiAiApi: {
            configured: config.hasGeminiKey,
            mode: config.hasGeminiKey ? 'LIVE_GEMINI_AI' : 'DETERMINISTIC_SAFETY_ENGINE'
          }
        },
        cache: cacheStats,
        system: {
          nodeVersion: process.version,
          environment: config.nodeEnv,
          memoryRssMb: Math.round(memory.rss / (1024 * 1024)),
          heapUsedMb: Math.round(memory.heapUsed / (1024 * 1024))
        }
      }
    });
  }
}
