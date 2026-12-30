import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createDeployment,
  getDeploymentById,
  listDeployments,
} from './deployments.service.js';
import { createDeploymentSchema } from './deployments.validation.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { items, meta } = await listDeployments(req.query);
    return sendSuccess(res, {
      message: 'Deployments retrieved',
      data: { deployments: items },
      meta,
    });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const deployment = await getDeploymentById(req.params.id);
    return sendSuccess(res, {
      message: 'Deployment details retrieved',
      data: { deployment },
    });
  })
);

router.post(
  '/',
  validate(createDeploymentSchema),
  asyncHandler(async (req, res) => {
    const { deployment, duplicate } = await createDeployment(req.body, {
      source: 'manual',
      actorUser: req.user,
    });
    return sendSuccess(res, {
      statusCode: duplicate ? 200 : 201,
      message: duplicate ? 'Deployment already recorded (idempotent match)' : 'Deployment recorded',
      data: { deployment, duplicate },
    });
  })
);

export const deploymentsRouter = router;

