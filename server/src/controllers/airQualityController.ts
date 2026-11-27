import { Request, Response, NextFunction } from 'express';
import { GoogleAirQualityService } from '../services/googleAirQualityService.js';
import { GoogleGeocodingService } from '../services/googleGeocodingService.js';

export class AirQualityController {
  public static async getCurrent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const lat = parseFloat(req.query.latitude as string);
      const lng = parseFloat(req.query.longitude as string);
      let locationName = req.query.locationName as string | undefined;

      if (!locationName) {
        const geo = await GoogleGeocodingService.reverseGeocode(lat, lng);
        locationName = geo.formattedAddress;
      }

      const data = await GoogleAirQualityService.getCurrentConditions(lat, lng, locationName);
      res.status(200).json({
        success: true,
        data
      });
    } catch (err) {
      next(err);
    }
  }

  public static async getForecast(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const lat = parseFloat(req.query.latitude as string);
      const lng = parseFloat(req.query.longitude as string);
      let locationName = req.query.locationName as string | undefined;

      if (!locationName) {
        const geo = await GoogleGeocodingService.reverseGeocode(lat, lng);
        locationName = geo.formattedAddress;
      }

      const data = await GoogleAirQualityService.getForecast(lat, lng, locationName);
      res.status(200).json({
        success: true,
        data
      });
    } catch (err) {
      next(err);
    }
  }
}
