import { Request, Response, NextFunction } from 'express';
import { GeminiService } from '../services/geminiService.js';
import { GoogleAirQualityService } from '../services/googleAirQualityService.js';
import { GoogleGeocodingService } from '../services/googleGeocodingService.js';
import { HealthProfile } from '../types/index.js';

export class GeminiController {
  public static async generateDailyPlan(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { latitude, longitude, profile } = req.body as {
        latitude: number;
        longitude: number;
        profile: HealthProfile;
      };

      const geo = await GoogleGeocodingService.reverseGeocode(latitude, longitude);
      const aqiData = await GoogleAirQualityService.getCurrentConditions(latitude, longitude, geo.formattedAddress);
      const plan = await GeminiService.generateDailyPlan(aqiData, profile);

      res.status(200).json({
        success: true,
        data: plan
      });
    } catch (err) {
      next(err);
    }
  }

  public static async chat(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { message, history, context } = req.body;
      const result = await GeminiService.chatWithAssistant(message, history, context);

      res.status(200).json({
        success: true,
        data: result
      });
    } catch (err) {
      next(err);
    }
  }
}
