import mongoose from 'mongoose';
import { DEPLOYMENT_STATUSES, Deployment } from '../../models/Deployment.js';
import { ENVIRONMENTS } from '../../models/Service.js';
import { AppError } from '../../utils/AppError.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../../utils/apiResponse.js';
import { writeAudit } from '../../utils/audit.js';
import { resolveService } from '../../utils/resolveService.js';

export async function listDeployments(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.service && mongoose.Types.ObjectId.isValid(query.service)) {
    filter.service = query.service;
  }

  if (query.environment && ENVIRONMENTS.includes(query.environment)) {
    filter.environment = query.environment;
  }

  if (query.status && DEPLOYMENT_STATUSES.includes(query.status)) {
    filter.status = query.status;
  }

  if (query.search) {
    const safe = escapeRegex(query.search.trim());
    filter.$or = [
      { version: { $regex: safe, $options: 'i' } },
      { commitSha: { $regex: safe, $options: 'i' } },
      { actor: { $regex: safe, $options: 'i' } },
      { branch: { $regex: safe, $options: 'i' } },
    ];
  }

  if (query.from || query.to) {
    filter.deployedAt = {};
    if (query.from) {
      const fromDate = new Date(query.from);
      if (!Number.isNaN(fromDate.getTime())) filter.deployedAt.$gte = fromDate;
    }
    if (query.to) {
      const toDate = new Date(query.to);
      if (!Number.isNaN(toDate.getTime())) filter.deployedAt.$lte = toDate;
    }
    if (Object.keys(filter.deployedAt).length === 0) delete filter.deployedAt;
  }

  const [items, total] = await Promise.all([
    Deployment.find(filter)
      .populate('service', 'name slug criticality')
      .sort({ deployedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Deployment.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getDeploymentById(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid deployment ID');
  }
  const deployment = await Deployment.findById(id)
    .populate('service', 'name slug criticality environments ownerTeam')
    .lean();
  if (!deployment) {
    throw new AppError(404, 'Deployment not found');
  }
  return deployment;
}

export async function createDeployment(payload, { source = 'manual', actorUser = null } = {}) {
  const service = await resolveService({
    serviceId: payload.serviceId,
    serviceSlug: payload.serviceSlug,
  });

  // Idempotency check for webhook retries with the same externalId.
  if (payload.externalId) {
    const existing = await Deployment.findOne({ externalId: payload.externalId }).populate(
      'service',
      'name slug criticality'
    );
    if (existing) {
      return { deployment: existing.toJSON(), duplicate: true };
    }
  }

  const deployedAt = payload.deployedAt ? new Date(payload.deployedAt) : new Date();
  const completedAt =
    payload.completedAt !== undefined
      ? payload.completedAt
      : payload.status !== 'started'
        ? deployedAt
        : null;

  const actorName = payload.actor || actorUser?.name || (source === 'webhook' ? 'CI Webhook' : 'Unknown');

  const deployment = await Deployment.create({
    service: service._id,
    environment: payload.environment,
    version: payload.version,
    commitSha: payload.commitSha || '',
    branch: payload.branch || 'main',
    actor: actorName,
    status: payload.status || 'success',
    deployedAt,
    completedAt,
    releaseUrl: payload.releaseUrl || '',
    notes: payload.notes || '',
    source,
    externalId: payload.externalId || undefined,
  });

  await writeAudit({
    actor: actorUser,
    actorLabel: actorUser?.name || actorName,
    entityType: 'deployment',
    entityId: deployment._id,
    action: source === 'webhook' ? 'deployment.ingested' : 'deployment.created',
    message: `${service.name} ${deployment.version} (${deployment.environment}) marked ${deployment.status}`,
    metadata: {
      serviceSlug: service.slug,
      environment: deployment.environment,
      status: deployment.status,
      source,
    },
  });

  const populated = await Deployment.findById(deployment._id)
    .populate('service', 'name slug criticality')
    .lean();

  return { deployment: populated, duplicate: false };
}

