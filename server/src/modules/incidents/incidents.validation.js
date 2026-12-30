import { z } from 'zod';
import { INCIDENT_STATUSES } from '../../models/Incident.js';

export const updateStatusSchema = z
  .object({
    status: z.enum(INCIDENT_STATUSES),
    resolutionSummary: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'resolved' && (!data.resolutionSummary || data.resolutionSummary.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['resolutionSummary'],
        message: 'A resolution summary (at least 5 characters) is required to resolve an incident',
      });
    }
  });

export const updateAssigneeSchema = z.object({
  assigneeId: z.string().trim().nullable(),
});

export const addNoteSchema = z.object({
  message: z.string().trim().min(2, 'Note cannot be empty').max(2000),
});

