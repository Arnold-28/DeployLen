import { z } from 'zod';

const alertmanagerAlertItemSchema = z.object({
  status: z.string().optional().default('firing'),
  labels: z.record(z.string(), z.any()).optional().default({}),
  annotations: z.record(z.string(), z.any()).optional().default({}),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  fingerprint: z.string().optional(),
  generatorURL: z.string().optional(),
});

export const alertmanagerWebhookSchema = z.object({
  receiver: z.string().optional(),
  status: z.string().optional(),
  alerts: z.array(alertmanagerAlertItemSchema).min(1, 'At least one alert is required').max(50),
  commonLabels: z.record(z.string(), z.any()).optional().default({}),
  commonAnnotations: z.record(z.string(), z.any()).optional().default({}),
});

export const sentryWebhookSchema = z
  .object({
    action: z.string().optional(),
    project: z.string().optional(),
    project_slug: z.string().optional(),
    environment: z.string().optional(),
    level: z.string().optional(),
    message: z.string().optional(),
    culprit: z.string().optional(),
    url: z.string().optional(),
    data: z
      .object({
        issue: z.record(z.string(), z.any()).optional(),
        event: z.record(z.string(), z.any()).optional(),
      })
      .optional(),
  })
  .refine((body) => Boolean(body.data?.issue || body.data?.event || body.message), {
    message: 'Expected Sentry payload with data.issue, data.event, or message',
  });

