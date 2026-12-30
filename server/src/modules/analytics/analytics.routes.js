import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { AuditLog } from '../../models/AuditLog.js';
import { buildPaginationMeta, parsePagination, sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { getAnalyticsOverview } from './analytics.service.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const data = await getAnalyticsOverview(req.query);
    return sendSuccess(res, {
      message: 'Analytics overview retrieved',
      data,
    });
  })
);

router.get(
  '/activity',
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query, { page: 1, limit: 25, maxLimit: 100 });
    const filter = {};
    const allowedEntityTypes = ['user', 'service', 'deployment', 'alert', 'incident'];
    if (req.query.entityType && allowedEntityTypes.includes(req.query.entityType)) {
      filter.entityType = req.query.entityType;
    }

    const [items, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('actor', 'name email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    return sendSuccess(res, {
      message: 'Activity feed retrieved',
      data: { activity: items },
      meta: buildPaginationMeta({ page, limit, total }),
    });
  })
);

export const analyticsRouter = router;

