import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireWebhookSecret } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ingestAlert } from '../alerts/alerts.service.js';
import { createAlertSchema } from '../alerts/alerts.validation.js';
import { createDeployment } from '../deployments/deployments.service.js';
import { createDeploymentSchema } from '../deployments/deployments.validation.js';
import { mapAlertmanagerPayload, mapSentryPayload } from './adapters.js';
import { alertmanagerWebhookSchema, sentryWebhookSchema } from './webhooks.validation.js';

const router = Router();

const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many webhook requests, please try again later.',
  },
});

router.use(webhookLimiter);
router.use(requireWebhookSecret);

router.post(
  '/deployments',
  validate(createDeploymentSchema),
  asyncHandler(async (req, res) => {
    const { deployment, duplicate } = await createDeployment(req.body, {
      source: 'webhook',
    });
    return sendSuccess(res, {
      statusCode: duplicate ? 200 : 201,
      message: duplicate ? 'Duplicate deployment event ignored' : 'Deployment webhook ingested',
      data: { deployment, duplicate },
    });
  })
);

router.post(
  '/alerts',
  validate(createAlertSchema),
  asyncHandler(async (req, res) => {
    const result = await ingestAlert(req.body, { sourceOverride: req.body.source || 'webhook' });
    return sendSuccess(res, {
      statusCode: result.deduplicated ? 200 : 201,
      message: result.deduplicated
        ? 'Alert deduplicated into existing incident'
        : 'Alert webhook ingested and incident opened',
      data: result,
    });
  })
);

router.post(
  '/alerts/alertmanager',
  validate(alertmanagerWebhookSchema),
  asyncHandler(async (req, res) => {
    const { firing, ignoredResolved } = mapAlertmanagerPayload(req.body);
    if (firing.length === 0) {
      return sendSuccess(res, {
        statusCode: 200,
        message: 'No firing alerts to ingest',
        data: { ingested: 0, deduplicated: 0, ignoredResolved, results: [] },
      });
    }

    const results = [];
    let deduplicated = 0;

    for (const mapped of firing) {
      if (!mapped.serviceSlug) {
        throw new AppError(
          400,
          'Alertmanager alert is missing labels.service (or service_slug/app/job) to identify a DeployLens service'
        );
      }
      const result = await ingestAlert(mapped, { sourceOverride: 'alertmanager' });
      if (result.deduplicated) deduplicated += 1;
      results.push({
        incidentId: result.incident?._id,
        incidentKey: result.incident?.incidentKey,
        deduplicated: result.deduplicated,
        hasDeploymentMatch: Boolean(result.incident?.correlation?.deployment),
      });
    }

    return sendSuccess(res, {
      statusCode: deduplicated === firing.length ? 200 : 201,
      message: `Processed ${firing.length} firing Alertmanager alert(s)`,
      data: {
        ingested: firing.length - deduplicated,
        deduplicated,
        ignoredResolved,
        results,
      },
    });
  })
);

router.post(
  '/alerts/sentry',
  validate(sentryWebhookSchema),
  asyncHandler(async (req, res) => {
    const mapped = mapSentryPayload(req.body);
    if (!mapped.serviceSlug) {
      throw new AppError(
        400,
        'Sentry payload is missing project slug (data.issue.project.slug or project_slug) to identify a DeployLens service'
      );
    }

    const result = await ingestAlert(mapped, { sourceOverride: 'sentry' });
    return sendSuccess(res, {
      statusCode: result.deduplicated ? 200 : 201,
      message: result.deduplicated
        ? 'Sentry alert deduplicated into existing incident'
        : 'Sentry alert ingested and incident opened',
      data: result,
    });
  })
);

export const webhooksRouter = router;
