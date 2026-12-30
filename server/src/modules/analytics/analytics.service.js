import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { AuditLog } from '../../models/AuditLog.js';
import { Deployment } from '../../models/Deployment.js';
import { Incident } from '../../models/Incident.js';
import { ENVIRONMENTS, Service } from '../../models/Service.js';

function getDateRange(rangeDays = 14) {
  const days = Math.min(90, Math.max(1, Number.parseInt(rangeDays, 10) || 14));
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);
  return { start, end, days };
}

function buildDayBuckets(start, days) {
  const map = new Map();
  for (let i = 0; i < days; i += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = d.toISOString().slice(0, 10);
    map.set(key, { date: key, success: 0, failed: 0, rolled_back: 0, started: 0, total: 0 });
  }
  return map;
}

export async function getAnalyticsOverview(query = {}) {
  const { start, end, days } = getDateRange(query.days);
  const deployMatch = { deployedAt: { $gte: start, $lte: end } };
  const incidentPeriodMatch = { openedAt: { $gte: start, $lte: end } };
  const activeIncidentMatch = { status: { $ne: 'resolved' } };

  if (query.environment && ENVIRONMENTS.includes(query.environment)) {
    deployMatch.environment = query.environment;
    incidentPeriodMatch.environment = query.environment;
    activeIncidentMatch.environment = query.environment;
  }

  if (query.service && mongoose.Types.ObjectId.isValid(query.service)) {
    const serviceObjId = new mongoose.Types.ObjectId(query.service);
    deployMatch.service = serviceObjId;
    incidentPeriodMatch.service = serviceObjId;
    activeIncidentMatch.service = serviceObjId;
  }

  const [
    totalServices,
    activeIncidents,
    criticalIncidents,
    deploymentsByDayRaw,
    deployStatusCountsRaw,
    incidentsBySeverityRaw,
    incidentsByStatusRaw,
    resolvedInPeriod,
    correlatedCount,
    recentIncidents,
    recentDeployments,
    recentActivity,
  ] = await Promise.all([
    Service.countDocuments({ isActive: true }),
    Incident.countDocuments(activeIncidentMatch),
    Incident.countDocuments({ ...activeIncidentMatch, severity: 'critical' }),
    Deployment.aggregate([
      { $match: deployMatch },
      {
        $group: {
          _id: {
            day: { $dateToString: { format: '%Y-%m-%d', date: '$deployedAt' } },
            status: '$status',
          },
          count: { $sum: 1 },
        },
      },
    ]),
    Deployment.aggregate([
      { $match: deployMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Incident.aggregate([
      { $match: incidentPeriodMatch },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]),
    Incident.aggregate([
      { $match: incidentPeriodMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Incident.find({
      ...incidentPeriodMatch,
      status: 'resolved',
      resolvedAt: { $ne: null },
    })
      .select('openedAt resolvedAt')
      .lean(),
    Incident.countDocuments({
      ...incidentPeriodMatch,
      'correlation.deployment': { $ne: null },
    }),
    Incident.find(
      query.service && mongoose.Types.ObjectId.isValid(query.service)
        ? {
            service: query.service,
            ...(query.environment && ENVIRONMENTS.includes(query.environment)
              ? { environment: query.environment }
              : {}),
          }
        : query.environment && ENVIRONMENTS.includes(query.environment)
          ? { environment: query.environment }
          : {}
    )
      .populate('service', 'name slug')
      .populate('assignee', 'name email')
      .populate('correlation.deployment', 'version status deployedAt')
      .sort({ openedAt: -1 })
      .limit(6)
      .lean(),
    Deployment.find(
      query.service && mongoose.Types.ObjectId.isValid(query.service)
        ? {
            service: query.service,
            ...(query.environment && ENVIRONMENTS.includes(query.environment)
              ? { environment: query.environment }
              : {}),
          }
        : query.environment && ENVIRONMENTS.includes(query.environment)
          ? { environment: query.environment }
          : {}
    )
      .populate('service', 'name slug')
      .sort({ deployedAt: -1 })
      .limit(6)
      .lean(),
    AuditLog.find().populate('actor', 'name email').sort({ createdAt: -1 }).limit(10).lean(),
  ]);

  const dayBuckets = buildDayBuckets(start, days);
  for (const row of deploymentsByDayRaw) {
    const bucket = dayBuckets.get(row._id.day);
    if (bucket) {
      bucket[row._id.status] = (bucket[row._id.status] || 0) + row.count;
      bucket.total += row.count;
    }
  }

  const deployStatusMap = Object.fromEntries(deployStatusCountsRaw.map((r) => [r._id, r.count]));
  const totalDeployments = Object.values(deployStatusMap).reduce((sum, n) => sum + n, 0);
  const failedDeployments = (deployStatusMap.failed || 0) + (deployStatusMap.rolled_back || 0);
  const deploymentFailureRate =
    totalDeployments > 0 ? Math.round((failedDeployments / totalDeployments) * 1000) / 10 : 0;

  let mttrMinutes = null;
  if (resolvedInPeriod.length > 0) {
    const totalMs = resolvedInPeriod.reduce((sum, inc) => {
      const diff = new Date(inc.resolvedAt).getTime() - new Date(inc.openedAt).getTime();
      return sum + Math.max(0, diff);
    }, 0);
    mttrMinutes = Math.round((totalMs / resolvedInPeriod.length / 60000) * 10) / 10;
  }

  const sevMap = Object.fromEntries(incidentsBySeverityRaw.map((r) => [r._id, r.count]));
  const statusMap = Object.fromEntries(incidentsByStatusRaw.map((r) => [r._id, r.count]));

  return {
    range: { days, start: start.toISOString(), end: end.toISOString() },
    correlationWindowMinutes: env.CORRELATION_WINDOW_MINUTES,
    kpis: {
      totalServices,
      activeIncidents,
      criticalIncidents,
      totalDeployments,
      failedDeployments,
      deploymentFailureRate,
      mttrMinutes,
      correlatedIncidents: correlatedCount,
      resolvedIncidents: resolvedInPeriod.length,
    },
    charts: {
      deploymentsByDay: Array.from(dayBuckets.values()),
      incidentsBySeverity: [
        { severity: 'critical', count: sevMap.critical || 0 },
        { severity: 'warning', count: sevMap.warning || 0 },
        { severity: 'info', count: sevMap.info || 0 },
      ],
      incidentsByStatus: [
        { status: 'open', count: statusMap.open || 0 },
        { status: 'acknowledged', count: statusMap.acknowledged || 0 },
        { status: 'investigating', count: statusMap.investigating || 0 },
        { status: 'resolved', count: statusMap.resolved || 0 },
      ],
    },
    recentIncidents,
    recentDeployments,
    recentActivity,
  };
}

