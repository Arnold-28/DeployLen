import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/deploylens'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters').optional(),
  JWT_EXPIRES_IN: z.string().default('1d'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  WEBHOOK_SECRET: z.string().min(8, 'WEBHOOK_SECRET must be at least 8 characters').optional(),
  CORRELATION_WINDOW_MINUTES: z.coerce.number().int().positive().max(1440).default(15),
  APP_BASE_URL: z.string().url().default('http://localhost:5173'),
  SLACK_WEBHOOK_URL: z.string().url().optional().or(z.literal('')),
  DISCORD_WEBHOOK_URL: z.string().url().optional().or(z.literal('')),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const isProduction = parsed.data.NODE_ENV === 'production';

if (isProduction && (!parsed.data.JWT_SECRET || !parsed.data.WEBHOOK_SECRET)) {
  console.error('JWT_SECRET and WEBHOOK_SECRET are required in production.');
  process.exit(1);
}

export const env = {
  ...parsed.data,
  // Never fall back to hardcoded secrets in production.
  JWT_SECRET: parsed.data.JWT_SECRET || 'dev-only-jwt-secret-change-in-env-file',
  WEBHOOK_SECRET: parsed.data.WEBHOOK_SECRET || 'dev-only-webhook-secret-change',
  SLACK_WEBHOOK_URL: parsed.data.SLACK_WEBHOOK_URL || '',
  DISCORD_WEBHOOK_URL: parsed.data.DISCORD_WEBHOOK_URL || '',
  isProduction,
  isTest: parsed.data.NODE_ENV === 'test',
  allowedOrigins: parsed.data.CLIENT_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};

