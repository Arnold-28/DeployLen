import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { sendError } from '../utils/apiResponse.js';

export function notFoundHandler(req, res) {
  return sendError(res, {
    statusCode: 404,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'resource';
    return sendError(res, {
      statusCode: 409,
      message: `A record with that ${field} already exists`,
      errors: [{ field, message: 'Must be unique' }],
    });
  }

  if (err instanceof mongoose.Error.CastError) {
    return sendError(res, {
      statusCode: 400,
      message: `Invalid identifier for ${err.path}`,
      errors: [{ field: err.path, message: 'Invalid ID format' }],
    });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return sendError(res, {
      statusCode: 400,
      message: 'Validation failed',
      errors,
    });
  }

  if (err?.type === 'entity.parse.failed') {
    return sendError(res, {
      statusCode: 400,
      message: 'Malformed JSON payload',
    });
  }

  const statusCode = err?.statusCode || 500;
  const message =
    err?.isOperational || statusCode < 500
      ? err.message
      : env.isProduction
        ? 'Internal server error'
        : err?.message || 'Internal server error';

  if (!env.isTest && statusCode >= 500) {
    console.error('[error]', err);
  }

  return sendError(res, {
    statusCode,
    message,
    errors: err?.errors,
  });
}

