import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { isDBReady } from './config/db.js';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { alertsRouter } from './modules/alerts/alerts.routes.js';
import { analyticsRouter } from './modules/analytics/analytics.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { deploymentsRouter } from './modules/deployments/deployments.routes.js';
import { incidentsRouter } from './modules/incidents/incidents.routes.js';
import { servicesRouter } from './modules/services/services.routes.js';
import { webhooksRouter } from './modules/webhooks/webhooks.routes.js';
import { sendSuccess } from './utils/apiResponse.js';
import { getNotificationConfig } from './utils/notifications.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Allow server-to-server requests (curl, Postman, webhooks) with no Origin header.
        if (!origin) return callback(null, true);
        if (env.allowedOrigins.includes(origin) || (!env.isProduction && origin.startsWith('http://localhost:'))) {
          return callback(null, true);
        }
        return callback(new Error(`CORS origin not allowed: ${origin}`));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(requestLogger);

  if (!env.isTest) {
    app.use(
      '/api/v1/auth',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 100,
        standardHeaders: true,
        legacyHeaders: false,
        message: { success: false, message: 'Too many authentication attempts, please wait.' },
      })
    );
  }

  app.get('/api/v1/health', (_req, res) => {
    const dbConnected = isDBReady();
    return sendSuccess(res, {
      statusCode: dbConnected ? 200 : 503,
      message: dbConnected ? 'DeployLens API is healthy' : 'Database connection unavailable',
      data: {
        status: dbConnected ? 'ok' : 'degraded',
        database: dbConnected ? 'connected' : 'disconnected',
        correlationWindowMinutes: env.CORRELATION_WINDOW_MINUTES,
        notifications: getNotificationConfig(),
        environment: env.NODE_ENV,
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/services', servicesRouter);
  app.use('/api/v1/deployments', deploymentsRouter);
  app.use('/api/v1/alerts', alertsRouter);
  app.use('/api/v1/incidents', incidentsRouter);
  app.use('/api/v1/webhooks', webhooksRouter);
  app.use('/api/v1/analytics', analyticsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

