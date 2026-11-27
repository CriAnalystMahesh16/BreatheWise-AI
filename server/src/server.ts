import { createApp } from './app.js';
import { config } from './config/environment.js';

const app = createApp();

const server = app.listen(config.port, '0.0.0.0', () => {
  console.info(`=======================================================`);
  console.info(`  BreatheWise AI Server running on port ${config.port}`);
  console.info(`  Environment: ${config.nodeEnv}`);
  console.info(`  Google Air Quality API: ${config.hasGoogleMapsKey ? 'LIVE KEY DETECTED' : 'FALLBACK SIMULATOR'}`);
  console.info(`  Google Gemini AI: ${config.hasGeminiKey ? 'LIVE KEY DETECTED' : 'SAFETY ENGINE'}`);
  console.info(`  Cloud Run compatibility: Ready (0.0.0.0:${config.port})`);
  console.info(`=======================================================`);
});

// Graceful shutdown handling for Cloud Run & container orchestration
function handleShutdown(signal: string) {
  console.info(`[Server] Received ${signal}, closing HTTP server gracefully...`);
  server.close(() => {
    console.info('[Server] HTTP server closed cleanly. Exiting process.');
    process.exit(0);
  });

  // Force close if it takes more than 10 seconds
  setTimeout(() => {
    console.error('[Server] Forcing shutdown after timeout.');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));
