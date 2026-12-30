import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createService,
  deactivateService,
  getServiceById,
  listServices,
  updateService,
} from './services.service.js';
import { createServiceSchema, updateServiceSchema } from './services.validation.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { items, meta } = await listServices(req.query);
    return sendSuccess(res, {
      message: 'Services retrieved',
      data: { services: items },
      meta,
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const data = await getServiceById(req.params.id);
    return sendSuccess(res, {
      message: 'Service details retrieved',
      data,
    });
  })
);

router.post(
  '/',
  requireRole('admin'),
  validate(createServiceSchema),
  asyncHandler(async (req, res) => {
    const service = await createService(req.body, req.user);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Service created',
      data: { service },
    });
  })
);

router.patch(
  '/:id',
  requireRole('admin'),
  validate(updateServiceSchema),
  asyncHandler(async (req, res) => {
    const service = await updateService(req.params.id, req.body, req.user);
    return sendSuccess(res, {
      message: 'Service updated',
      data: { service },
    });
  })
);

router.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const service = await deactivateService(req.params.id, req.user);
    return sendSuccess(res, {
      message: 'Service deactivated',
      data: { service },
    });
  })
);

export const servicesRouter = router;

