import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { Alert, ALERT_SEVERITIES } from '../../models/Alert.js';
import { nextIncidentKey } from '../../models/Counter.js';
import { Deployment } from '../../models/Deployment.js';
import { Incident } from '../../models/Incident.js';
import { ENVIRONMENTS } from '../../models/Service.js';
import { buildPaginationMeta, parsePagination } from '../../utils/apiResponse.js';
import { writeAudit } from '../../utils/audit.js';
import { notifyCriticalIncident } from '../../utils/notifications.js';
import { resolveService } from '../../utils/resolveService.js';

const SEVERITY_RANK = { info: 1, warning: 2, critical: 3 };

function buildFingerprint({ serviceSlug, environment, fingerprint, title }) {
  if (fingerprint && fingerprint.trim()) {
    return fingerprint.trim().toLowerCase();
  }
  const normalizedTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${serviceSlug}-${environment}-${normalizedTitle}`;
}

export async function findPossibleDeploymentMatch({
  serviceId,
  environment,
  occurredAt,
  windowMinutes = env.CORRELATION_WINDOW_MINUTES,
}) {
  const alertTime = new Date(occurredAt);
  const windowStart = new Date(alertTime.getTime() - windowMinutes * 60 * 1000);

  const candidate = await Deployment.findOne({
    service: serviceId,
    environment,
    status: 'success',
    deployedAt: {
      $gte: windowStart,
      $lte: alertTime,
    },
  })
    .sort({ deployedAt: -1 })
    .lean();

  if (!candidate) {
    return null;
  }

  const deltaMinutes = Math.max(
    0,
    Math.round(((alertTime.getTime() - new Date(candidate.deployedAt).getTime()) / 60000) * 10) / 10
  );

  return {
    deployment: candidate._id,
    matchedAt: new Date(),
    deltaMinutes,
    windowMinutes,
    confidenceLabel: 'Possible recent deployment match',
    reason: `Successful deployment ${candidate.version} occurred ${deltaMinutes} min before this alert in ${environment} (within the ${windowMinutes}-minute correlation window). This is a time-proximity heuristic, not proof of causation.`,
  };
}

export async function listAlerts(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.service && mongoose.Types.ObjectId.isValid(query.service)) {
    filter.service = query.service;
  }
  if (query.environment && ENVIRONMENTS.includes(query.environment)) {
    filter.environment = query.environment;
  }
  if (query.severity && ALERT_SEVERITIES.includes(query.severity)) {
    filter.severity = query.severity;
  }

  const [items, total] = await Promise.all([
    Alert.find(filter)
      .populate('service', 'name slug')
      .populate('incident', 'incidentKey status severity')
      .sort({ occurredAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Alert.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function ingestAlert(payload, { sourceOverride, actorUser = null } = {}) {
  const service = await resolveService({
    serviceId: payload.serviceId,
    serviceSlug: payload.serviceSlug,
  });

  // Idempotency guard for external webhook retries.
  if (payload.externalAlertId) {
    const existingByExternalId = await Alert.findOne({ externalAlertId: payload.externalAlertId })
      .populate('service', 'name slug')
      .populate('incident', 'incidentKey status severity correlation');
    if (existingByExternalId) {
      const incident = existingByExternalId.incident
        ? await Incident.findById(existingByExternalId.incident._id)
            .populate('service', 'name slug criticality')
            .populate('assignee', 'name email')
            .populate('correlation.deployment', 'version status environment deployedAt commitSha branch actor')
            .lean()
        : null;
      return {
        alert: existingByExternalId.toJSON(),
        incident,
        deduplicated: true,
        idempotentReplay: true,
      };
    }
  }

  const occurredAt = payload.occurredAt ? new Date(payload.occurredAt) : new Date();
  const environment = payload.environment;
  const source = sourceOverride || payload.source || 'manual';
  const fingerprint = buildFingerprint({
    serviceSlug: service.slug,
    environment,
    fingerprint: payload.fingerprint,
    title: payload.title,
  });

  // Check if an unresolved incident already exists with the same service + environment + fingerprint.
  const openIncident = await Incident.findOne({
    service: service._id,
    environment,
    fingerprint,
    status: { $ne: 'resolved' },
  });

  if (openIncident) {
    let alertDoc = await Alert.findOne({
      incident: openIncident._id,
      fingerprint,
    });

    if (alertDoc) {
      alertDoc.occurrenceCount += 1;
      alertDoc.lastSeenAt = occurredAt > alertDoc.lastSeenAt ? occurredAt : alertDoc.lastSeenAt;
      if (SEVERITY_RANK[payload.severity] > SEVERITY_RANK[alertDoc.severity]) {
        alertDoc.severity = payload.severity;
      }
      await alertDoc.save();
    } else {
      alertDoc = await Alert.create({
        service: service._id,
        environment,
        source,
        externalAlertId: payload.externalAlertId || undefined,
        title: payload.title,
        message: payload.message || '',
        severity: payload.severity,
        fingerprint,
        occurredAt,
        lastSeenAt: occurredAt,
        occurrenceCount: 1,
        incident: openIncident._id,
      });
      openIncident.alerts.push(alertDoc._id);
    }

    openIncident.alertCount += 1;
    if (SEVERITY_RANK[payload.severity] > SEVERITY_RANK[openIncident.severity]) {
      openIncident.severity = payload.severity;
    }
    await openIncident.save();

    await writeAudit({
      actor: actorUser,
      actorLabel: actorUser?.name || source,
      entityType: 'incident',
      entityId: openIncident._id,
      action: 'alert.deduplicated',
      message: `Grouped duplicate alert "${payload.title}" (occurrence #${openIncident.alertCount})`,
      metadata: { fingerprint, severity: payload.severity, source },
    });

    const [hydratedAlert, hydratedIncident] = await Promise.all([
      Alert.findById(alertDoc._id).populate('service', 'name slug').lean(),
      Incident.findById(openIncident._id)
        .populate('service', 'name slug criticality')
        .populate('assignee', 'name email')
        .populate(
          'correlation.deployment',
          'version status environment deployedAt commitSha branch actor'
        )
        .lean(),
    ]);

    return {
      alert: hydratedAlert,
      incident: hydratedIncident,
      deduplicated: true,
      idempotentReplay: false,
    };
  }

  // New alert -> check for a possible recent successful deployment match.
  const correlation = await findPossibleDeploymentMatch({
    serviceId: service._id,
    environment,
    occurredAt,
  });

  const alertDoc = await Alert.create({
    service: service._id,
    environment,
    source,
    externalAlertId: payload.externalAlertId || undefined,
    title: payload.title,
    message: payload.message || '',
    severity: payload.severity,
    fingerprint,
    occurredAt,
    lastSeenAt: occurredAt,
    occurrenceCount: 1,
  });

  const incidentKey = await nextIncidentKey();
  const incident = await Incident.create({
    incidentKey,
    title: payload.title,
    summary: payload.message || `Triggered by ${source} alert on ${service.name} (${environment}).`,
    service: service._id,
    environment,
    fingerprint,
    severity: payload.severity,
    status: 'open',
    alerts: [alertDoc._id],
    alertCount: 1,
    correlation,
    openedAt: occurredAt,
  });

  alertDoc.incident = incident._id;
  await alertDoc.save();

  await writeAudit({
    actor: actorUser,
    actorLabel: actorUser?.name || source,
    entityType: 'incident',
    entityId: incident._id,
    action: 'incident.opened',
    message: correlation
      ? `Incident ${incidentKey} opened from alert "${payload.title}". ${correlation.reason}`
      : `Incident ${incidentKey} opened from alert "${payload.title}". No recent successful deployment found within ${env.CORRELATION_WINDOW_MINUTES} minutes.`,
    metadata: {
      fingerprint,
      severity: payload.severity,
      source,
      hasDeploymentMatch: Boolean(correlation),
      deltaMinutes: correlation?.deltaMinutes ?? null,
    },
  });

  const [hydratedAlert, hydratedIncident] = await Promise.all([
    Alert.findById(alertDoc._id).populate('service', 'name slug').lean(),
    Incident.findById(incident._id)
      .populate('service', 'name slug criticality')
      .populate('assignee', 'name email')
      .populate(
        'correlation.deployment',
        'version status environment deployedAt commitSha branch actor'
      )
      .lean(),
  ]);

  let notifications = { attempted: false, results: [] };
  if (hydratedIncident.severity === 'critical') {
    notifications = await notifyCriticalIncident({
      incident: hydratedIncident,
      service,
    });
    if (notifications.attempted) {
      const sentChannels = notifications.results.filter((r) => r.sent).map((r) => r.channel);
      const failedChannels = notifications.results
        .filter((r) => !r.sent)
        .map((r) => `${r.channel} (${r.error})`);
      const summaryParts = [];
      if (sentChannels.length) summaryParts.push(`sent to ${sentChannels.join(', ')}`);
      if (failedChannels.length) summaryParts.push(`failed: ${failedChannels.join(', ')}`);

      await writeAudit({
        actor: null,
        actorLabel: 'Notification Service',
        entityType: 'incident',
        entityId: incident._id,
        action: sentChannels.length ? 'incident.notification_sent' : 'incident.notification_failed',
        message: `Critical incident notification ${summaryParts.join('; ')}`,
        metadata: { results: notifications.results },
      });
    }
  }

  return {
    alert: hydratedAlert,
    incident: hydratedIncident,
    deduplicated: false,
    idempotentReplay: false,
    notifications,
  };
}

