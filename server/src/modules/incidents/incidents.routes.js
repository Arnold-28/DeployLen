import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  addIncidentNote,
  assignIncident,
  getIncidentById,
  listIncidents,
  transitionIncidentStatus,
} from './incidents.service.js';
import {
  addNoteSchema,
  updateAssigneeSchema,
  updateStatusSchema,
} from './incidents.validation.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { items, meta } = await listIncidents(req.query);
    return sendSuccess(res, {
      message: 'Incidents retrieved',
      data: { incidents: items },
      meta,
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const data = await getIncidentById(req.params.id);
    return sendSuccess(res, {
      message: 'Incident details retrieved',
      data,
    });
  })
);

router.patch(
  '/:id/status',
  validate(updateStatusSchema),
  asyncHandler(async (req, res) => {
    const incident = await transitionIncidentStatus(req.params.id, req.body, req.user);
    return sendSuccess(res, {
      message: `Incident marked as ${incident.status}`,
      data: { incident },
    });
  })
);

router.patch(
  '/:id/assignee',
  validate(updateAssigneeSchema),
  asyncHandler(async (req, res) => {
    const incident = await assignIncident(req.params.id, req.body, req.user);
    return sendSuccess(res, {
      message: 'Incident assignment updated',
      data: { incident },
    });
  })
);

router.post(
  '/:id/notes',
  validate(addNoteSchema),
  asyncHandler(async (req, res) => {
    const note = await addIncidentNote(req.params.id, req.body, req.user);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Investigation note added',
      data: { note },
    });
  })
);

export const incidentsRouter = router;

