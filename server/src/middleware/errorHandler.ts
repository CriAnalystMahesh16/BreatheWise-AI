import { Request, Response, NextFunction } from 'express';
import { config } from '../config/environment.js';

export interface AppError extends Error {
  statusCode?: number;
  code?: string;
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Endpoint ${req.method} ${req.originalUrl} not found.`
    }
  });
}

export function errorHandler(
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const statusCode = err.statusCode || 500;
  const message = statusCode === 500 && config.isProduction 
    ? 'An unexpected internal error occurred. Please try again later.' 
    : err.message || 'Internal server error';

  if (!config.isTest) {
    console.error(`[Server Error] [Status ${statusCode}]`, err.message);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message
    }
  });
}
