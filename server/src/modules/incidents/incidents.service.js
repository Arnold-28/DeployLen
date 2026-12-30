import mongoose from 'mongoose';
import { ALERT_SEVERITIES } from '../../models/Alert.js';
import { AuditLog } from '../../models/AuditLog.js';
import { ALLOWED_STATUS_TRANSITIONS, INCIDENT_STATUSES, Incident } from '../../models/Incident.js';
import { ENVIRONMENTS } from '../../models/Service.js';
import { User } from '../../models/User.js';
import { AppError } from '../../utils/AppError.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../../utils/apiResponse.js';
import { writeAudit } from '../../utils/audit.js';

function populateIncidentQuery(query) {
  return query
    .populate('service', 'name slug criticality ownerTeam')
    .populate('assignee', 'name email role')
    .populate(
      'correlation.deployment',
      'version status environment deployedAt commitSha branch actor releaseUrl'
    );
}

export async function listIncidents(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.status && INCIDENT_STATUSES.includes(query.status)) {
    filter.status = query.status;
  } else if (query.status === 'active') {
    filter.status = { $ne: 'resolved' };
  }

  if (query.severity && ALERT_SEVERITIES.includes(query.severity)) {
    filter.severity = query.severity;
  }

  if (query.environment && ENVIRONMENTS.includes(query.environment)) {
    filter.environment = query.environment;
  }

  if (query.service && mongoose.Types.ObjectId.isValid(query.service)) {
    filter.service = query.service;
  }

  if (query.assignee && mongoose.Types.ObjectId.isValid(query.assignee)) {
    filter.assignee = query.assignee;
  }

  if (query.correlated === 'true') {
    filter['correlation.deployment'] = { $ne: null };
  }

  if (query.search) {
    const safe = escapeRegex(query.search.trim());
    filter.$or = [
      { incidentKey: { $regex: safe, $options: 'i' } },
      { title: { $regex: safe, $options: 'i' } },
      { fingerprint: { $regex: safe, $options: 'i' } },
    ];
  }

  const [items, total] = await Promise.all([
    populateIncidentQuery(Incident.find(filter))
      .sort({ openedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Incident.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getIncidentById(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid incident ID');
  }

  const incident = await populateIncidentQuery(
    Incident.findById(id).populate('alerts', 'title message severity source occurredAt lastSeenAt occurrenceCount fingerprint')
  ).lean();

  if (!incident) {
    throw new AppError(404, 'Incident not found');
  }

  const timeline = await AuditLog.find({ entityType: 'incident', entityId: id })
    .populate('actor', 'name email role')
    .sort({ createdAt: -1 })
    .lean();

  return { incident, timeline };
}

export async function transitionIncidentStatus(id, { status, resolutionSummary }, actor) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid incident ID');
  }

  const incident = await Incident.findById(id);
  if (!incident) {
    throw new AppError(404, 'Incident not found');
  }

  if (incident.status === status) {
    throw new AppError(400, `Incident is already ${status}`);
  }

  const allowed = ALLOWED_STATUS_TRANSITIONS[incident.status] || [];
  if (!allowed.includes(status)) {
    throw new AppError(
      400,
      `Cannot transition incident from "${incident.status}" to "${status}". Allowed next states: ${
        allowed.length ? allowed.join(', ') : 'none'
      }.`
    );
  }

  if (status === 'resolved' && (!resolutionSummary || resolutionSummary.trim().length < 5)) {
    throw new AppError(400, 'Resolution summary is required before resolving an incident', [
      { field: 'resolutionSummary', message: 'Provide at least 5 characters' },
    ]);
  }

  const previousStatus = incident.status;
  incident.status = status;

  if (status === 'acknowledged' && !incident.acknowledgedAt) {
    incident.acknowledgedAt = new Date();
  }
  if (status === 'investigating' && !incident.acknowledgedAt) {
    incident.acknowledgedAt = new Date();
  }
  if (status === 'resolved') {
    if (!incident.acknowledgedAt) incident.acknowledgedAt = new Date();
    incident.resolvedAt = new Date();
    incident.resolutionSummary = resolutionSummary.trim();
  }

  await incident.save();

  await writeAudit({
    actor,
    entityType: 'incident',
    entityId: incident._id,
    action: 'incident.status_changed',
    message:
      status === 'resolved'
        ? `Status changed from ${previousStatus} to resolved. Summary: ${incident.resolutionSummary}`
        : `Status changed from ${previousStatus} to ${status}`,
    metadata: { from: previousStatus, to: status },
  });

  return populateIncidentQuery(Incident.findById(incident._id)).lean();
}

export async function assignIncident(id, { assigneeId }, actor) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid incident ID');
  }

  const incident = await Incident.findById(id);
  if (!incident) {
    throw new AppError(404, 'Incident not found');
  }

  let assigneeUser = null;
  if (assigneeId) {
    if (!mongoose.Types.ObjectId.isValid(assigneeId)) {
      throw new AppError(400, 'Invalid assignee ID');
    }
    assigneeUser = await User.findById(assigneeId).select('name email role');
    if (!assigneeUser) {
      throw new AppError(404, 'Assignee user not found');
    }
  }

  incident.assignee = assigneeUser ? assigneeUser._id : null;
  await incident.save();

  await writeAudit({
    actor,
    entityType: 'incident',
    entityId: incident._id,
    action: 'incident.assigned',
    message: assigneeUser
      ? `Assigned incident to ${assigneeUser.name}`
      : 'Unassigned incident',
    metadata: { assigneeId: assigneeUser?._id || null },
  });

  return populateIncidentQuery(Incident.findById(incident._id)).lean();
}

export async function addIncidentNote(id, { message }, actor) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid incident ID');
  }

  const incident = await Incident.findById(id);
  if (!incident) {
    throw new AppError(404, 'Incident not found');
  }

  const note = await writeAudit({
    actor,
    entityType: 'incident',
    entityId: incident._id,
    action: 'incident.note_added',
    message: message.trim(),
  });

  return AuditLog.findById(note._id).populate('actor', 'name email role').lean();
}

