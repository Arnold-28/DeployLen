import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ingestAlert, listAlerts } from './alerts.service.js';
import { createAlertSchema } from './alerts.validation.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { items, meta } = await listAlerts(req.query);
    return sendSuccess(res, {
      message: 'Alerts retrieved',
      data: { alerts: items },
      meta,
    });
  })
);

router.post(
  '/',
  validate(createAlertSchema),
  asyncHandler(async (req, res) => {
    const result = await ingestAlert(req.body, { actorUser: req.user });
    return sendSuccess(res, {
      statusCode: result.deduplicated ? 200 : 201,
      message: result.deduplicated
        ? 'Alert grouped into existing active incident'
        : 'Alert received and incident opened',
      data: result,
    });
  })
);

export const alertsRouter = router;

