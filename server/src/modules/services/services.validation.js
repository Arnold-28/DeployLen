import { z } from 'zod';
import { CRITICALITIES, ENVIRONMENTS } from '../../models/Service.js';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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

export const createServiceSchema = z.object({
  name: z.string().trim().min(2, 'Service name is required').max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(slugRegex, 'Slug must use lowercase letters, numbers and hyphens')
    .max(80)
    .optional(),
  description: z.string().trim().max(500).optional().default(''),
  owner: z.string().trim().optional().nullable(),
  ownerTeam: z.string().trim().max(100).optional().default('Platform Engineering'),
  repositoryUrl: optionalUrl,
  criticality: z.enum(CRITICALITIES).default('medium'),
  environments: z
    .array(z.enum(ENVIRONMENTS))
    .min(1, 'Select at least one environment')
    .default(['development', 'staging', 'production']),
  isActive: z.boolean().optional().default(true),
});

export const updateServiceSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).optional(),
    owner: z.string().trim().optional().nullable(),
    ownerTeam: z.string().trim().max(100).optional(),
    repositoryUrl: optionalUrl.optional(),
    criticality: z.enum(CRITICALITIES).optional(),
    environments: z.array(z.enum(ENVIRONMENTS)).min(1).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

