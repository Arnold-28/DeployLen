import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function timingSafeCompare(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    throw new AppError(401, 'Authentication required');
  }

  const token = header.slice(7).trim();
  if (!token) {
    throw new AppError(401, 'Authentication token missing');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw new AppError(401, 'Invalid or expired authentication token');
  }

  const user = await User.findById(decoded.sub).select('-passwordHash');
  if (!user) {
    throw new AppError(401, 'User account not found');
  }

  req.user = user;
  next();
});

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'You do not have permission to perform this action'));
    }
    next();
  };
}

export function requireWebhookSecret(req, _res, next) {
  const provided = req.headers['x-webhook-secret'];
  if (!provided || typeof provided !== 'string') {
    return next(new AppError(401, 'Missing x-webhook-secret header'));
  }
  if (!timingSafeCompare(provided, env.WEBHOOK_SECRET)) {
    return next(new AppError(401, 'Invalid webhook secret'));
  }
  next();
}

