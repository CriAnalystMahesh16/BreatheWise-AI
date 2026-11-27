import { Request, Response, NextFunction } from 'express';
import { GoogleGeocodingService } from '../services/googleGeocodingService.js';
import { sanitizeText } from '../utils/sanitizer.js';

export class GeocodeController {
  public static async search(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawQuery = (req.query.query as string) || '';
      const cleanQuery = sanitizeText(rawQuery, 100);

      const result = await GoogleGeocodingService.searchAddress(cleanQuery);
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (err) {
      next(err);
    }
  }

  public static async reverse(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const lat = parseFloat(req.query.latitude as string);
      const lng = parseFloat(req.query.longitude as string);

      const result = await GoogleGeocodingService.reverseGeocode(lat, lng);
      res.status(200).json({
        success: true,
        data: result
      });
    } catch (err) {
      next(err);
    }
  }
}
