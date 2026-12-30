import { z } from 'zod';
import { ALERT_SEVERITIES } from '../../models/Alert.js';
import { ENVIRONMENTS } from '../../models/Service.js';

export const createAlertSchema = z
  .object({
    serviceId: z.string().trim().optional(),
    serviceSlug: z.string().trim().toLowerCase().optional(),
    environment: z.enum(ENVIRONMENTS),
    source: z.string().trim().min(1).max(100).optional().default('manual'),
    externalAlertId: z.string().trim().max(160).optional(),
    title: z.string().trim().min(3, 'Alert title is required').max(180),
    message: z.string().trim().max(2000).optional().default(''),
    severity: z.enum(ALERT_SEVERITIES).default('warning'),
    fingerprint: z.string().trim().min(2).max(200).optional(),
    occurredAt: z.coerce.date().optional(),
  })
  .refine((data) => Boolean(data.serviceId || data.serviceSlug), {
    message: 'Either serviceId or serviceSlug is required',
    path: ['serviceId'],
  });

