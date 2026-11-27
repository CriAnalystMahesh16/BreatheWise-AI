import dotenv from 'dotenv';
import path from 'path';

// Load .env from root or server
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '8080', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  
  // Google Services API Keys (kept strictly on server)
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  
  // Caching & Performance
  cacheTtlSeconds: parseInt(process.env.CACHE_TTL_SECONDS || '900', 10), // 15 mins default
  
  // Security & Rate Limiting
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 mins
  rateLimitMaxRequests: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  
  // Feature verification
  get hasGeminiKey(): boolean {
    return Boolean(this.geminiApiKey && this.geminiApiKey.trim().length > 10);
  },
  get hasGoogleMapsKey(): boolean {
    return Boolean(this.googleMapsApiKey && this.googleMapsApiKey.trim().length > 10);
  }
};
