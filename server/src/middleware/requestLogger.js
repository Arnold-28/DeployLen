import { env } from '../config/env.js';

export function requestLogger(req, res, next) {
  if (env.isTest) {
    return next();
  }
  const start = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const entry = {
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs,
      timestamp: new Date().toISOString(),
    };
    console.log(JSON.stringify(entry));
  });
  next();
}

