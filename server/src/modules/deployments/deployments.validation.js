import { z } from 'zod';
import { DEPLOYMENT_STATUSES } from '../../models/Deployment.js';
import { ENVIRONMENTS } from '../../models/Service.js';

const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Enter a valid http(s) URL' }
  )
  .optional()
  .default('');

export const createDeploymentSchema = z
  .object({
    serviceId: z.string().trim().optional(),
    serviceSlug: z.string().trim().toLowerCase().optional(),
    environment: z.enum(ENVIRONMENTS),
    version: z.string().trim().min(1, 'Version is required').max(80),
    commitSha: z.string().trim().max(64).optional().default(''),
    branch: z.string().trim().max(120).optional().default('main'),
    actor: z.string().trim().min(1, 'Actor is required').max(120).optional(),
    status: z.enum(DEPLOYMENT_STATUSES).default('success'),
    deployedAt: z.coerce.date().optional(),
    completedAt: z.coerce.date().optional().nullable(),
    releaseUrl: optionalUrl,
    notes: z.string().trim().max(500).optional().default(''),
    externalId: z.string().trim().max(160).optional(),
  })
  .refine((data) => Boolean(data.serviceId || data.serviceSlug), {
    message: 'Either serviceId or serviceSlug is required',
    path: ['serviceId'],
  });

