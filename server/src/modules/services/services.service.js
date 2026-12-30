import mongoose from 'mongoose';
import { Deployment } from '../../models/Deployment.js';
import { Incident } from '../../models/Incident.js';
import { CRITICALITIES, ENVIRONMENTS, Service } from '../../models/Service.js';
import { AppError } from '../../utils/AppError.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../../utils/apiResponse.js';
import { writeAudit } from '../../utils/audit.js';

function slugify(input) {
  return String(input)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function listServices(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.search) {
    const safe = escapeRegex(query.search.trim());
    filter.$or = [
      { name: { $regex: safe, $options: 'i' } },
      { slug: { $regex: safe, $options: 'i' } },
      { ownerTeam: { $regex: safe, $options: 'i' } },
    ];
  }

  if (query.criticality && CRITICALITIES.includes(query.criticality)) {
    filter.criticality = query.criticality;
  }

  if (query.environment && ENVIRONMENTS.includes(query.environment)) {
    filter.environments = query.environment;
  }

  if (query.isActive === 'true' || query.isActive === 'false') {
    filter.isActive = query.isActive === 'true';
  }

  const sortMap = {
    name: { name: 1 },
    criticality: { criticality: -1, name: 1 },
    newest: { createdAt: -1 },
  };
  const sort = sortMap[query.sort] || { name: 1 };

  const [services, total] = await Promise.all([
    Service.find(filter)
      .populate('owner', 'name email role')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Service.countDocuments(filter),
  ]);

  const serviceIds = services.map((s) => s._id);
  const [openCounts, lastDeployments] = await Promise.all([
    Incident.aggregate([
      { $match: { service: { $in: serviceIds }, status: { $ne: 'resolved' } } },
      { $group: { _id: '$service', count: { $sum: 1 } } },
    ]),
    Deployment.aggregate([
      { $match: { service: { $in: serviceIds } } },
      { $sort: { deployedAt: -1 } },
      {
        $group: {
          _id: '$service',
          lastDeployment: { $first: { version: '$version', status: '$status', environment: '$environment', deployedAt: '$deployedAt' } },
          totalDeployments: { $sum: 1 },
        },
      },
    ]),
  ]);

  const openMap = new Map(openCounts.map((item) => [item._id.toString(), item.count]));
  const deployMap = new Map(lastDeployments.map((item) => [item._id.toString(), item]));

  const items = services.map((service) => {
    const dep = deployMap.get(service._id.toString());
    return {
      ...service,
      openIncidents: openMap.get(service._id.toString()) || 0,
      totalDeployments: dep?.totalDeployments || 0,
      lastDeployment: dep?.lastDeployment || null,
    };
  });

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getServiceById(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid service ID');
  }
  const service = await Service.findById(id).populate('owner', 'name email role').lean();
  if (!service) {
    throw new AppError(404, 'Service not found');
  }

  const [recentDeployments, recentIncidents, openIncidentCount] = await Promise.all([
    Deployment.find({ service: id }).sort({ deployedAt: -1 }).limit(10).lean(),
    Incident.find({ service: id })
      .populate('assignee', 'name email')
      .populate('correlation.deployment', 'version status environment deployedAt commitSha')
      .sort({ openedAt: -1 })
      .limit(10)
      .lean(),
    Incident.countDocuments({ service: id, status: { $ne: 'resolved' } }),
  ]);

  return {
    service: { ...service, openIncidents: openIncidentCount },
    recentDeployments,
    recentIncidents,
  };
}

export async function createService(payload, actor) {
  const slug = payload.slug || slugify(payload.name);
  if (!slug) {
    throw new AppError(400, 'Could not derive a valid slug from service name');
  }

  const existing = await Service.findOne({ slug });
  if (existing) {
    throw new AppError(409, `Service with slug "${slug}" already exists`, [
      { field: 'slug', message: 'Slug must be unique' },
    ]);
  }

  const ownerId =
    payload.owner && mongoose.Types.ObjectId.isValid(payload.owner)
      ? payload.owner
      : actor?._id || null;

  const service = await Service.create({
    ...payload,
    slug,
    owner: ownerId,
    environments: [...new Set(payload.environments)],
  });

  await writeAudit({
    actor,
    entityType: 'service',
    entityId: service._id,
    action: 'service.created',
    message: `Created service ${service.name} (${service.slug})`,
    metadata: { criticality: service.criticality, environments: service.environments },
  });

  return Service.findById(service._id).populate('owner', 'name email role').lean();
}

export async function updateService(id, payload, actor) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid service ID');
  }

  const updates = { ...payload };
  if (updates.environments) {
    updates.environments = [...new Set(updates.environments)];
  }
  if (updates.owner === '') {
    updates.owner = null;
  }

  const service = await Service.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  }).populate('owner', 'name email role');

  if (!service) {
    throw new AppError(404, 'Service not found');
  }

  await writeAudit({
    actor,
    entityType: 'service',
    entityId: service._id,
    action: 'service.updated',
    message: `Updated service ${service.name}`,
    metadata: { updatedFields: Object.keys(updates) },
  });

  return service.toJSON();
}

export async function deactivateService(id, actor) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid service ID');
  }
  const service = await Service.findByIdAndUpdate(
    id,
    { isActive: false },
    { new: true }
  ).populate('owner', 'name email role');

  if (!service) {
    throw new AppError(404, 'Service not found');
  }

  await writeAudit({
    actor,
    entityType: 'service',
    entityId: service._id,
    action: 'service.deactivated',
    message: `Deactivated service ${service.name}`,
  });

  return service.toJSON();
}

