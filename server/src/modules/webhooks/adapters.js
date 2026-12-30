import { ENVIRONMENTS } from '../../models/Service.js';

function toSlug(value) {
  if (!value) return '';
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeEnvironment(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (ENVIRONMENTS.includes(raw)) return raw;
  if (raw === 'prod' || raw === 'live') return 'production';
  if (raw === 'stage' || raw === 'qa' || raw === 'uat') return 'staging';
  if (raw === 'dev' || raw === 'local') return 'development';
  return 'production';
}

function normalizeSeverity(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (['critical', 'crit', 'fatal', 'page', 'p1', 'error', 'high'].includes(raw)) {
    return 'critical';
  }
  if (['warning', 'warn', 'medium', 'p2', 'p3'].includes(raw)) {
    return 'warning';
  }
  if (['info', 'informational', 'low', 'debug'].includes(raw)) {
    return 'info';
  }
  return 'warning';
}

export function mapAlertmanagerPayload(body) {
  const commonLabels = body.commonLabels || {};
  const commonAnnotations = body.commonAnnotations || {};

  const firing = [];
  let ignoredResolved = 0;

  for (const item of body.alerts || []) {
    const status = String(item.status || body.status || 'firing').toLowerCase();
    if (status === 'resolved') {
      ignoredResolved += 1;
      continue;
    }

    const labels = { ...commonLabels, ...(item.labels || {}) };
    const annotations = { ...commonAnnotations, ...(item.annotations || {}) };

    const serviceSlug = toSlug(
      labels.service || labels.service_slug || labels.serviceSlug || labels.app || labels.job
    );
    const environment = normalizeEnvironment(labels.environment || labels.env);
    const severity = normalizeSeverity(labels.severity);
    const title = String(annotations.summary || labels.alertname || 'Alertmanager alert')
      .trim()
      .slice(0, 180);
    const description = String(annotations.description || '').trim();
    const messageParts = [];
    if (description) messageParts.push(description);
    if (labels.instance) messageParts.push(`Instance: ${labels.instance}`);
    if (item.generatorURL) messageParts.push(`Source URL: ${item.generatorURL}`);

    const fingerprint = item.fingerprint
      ? `am-${String(item.fingerprint).trim().toLowerCase()}`
      : undefined;

    const occurredAt =
      item.startsAt && !Number.isNaN(new Date(item.startsAt).getTime())
        ? new Date(item.startsAt)
        : undefined;

    firing.push({
      serviceSlug,
      environment,
      source: 'alertmanager',
      externalAlertId:
        item.fingerprint && item.startsAt
          ? `am-${item.fingerprint}-${item.startsAt}`.slice(0, 160)
          : undefined,
      title: title.length >= 3 ? title : `Alert: ${title}`,
      message: messageParts.join('\n').slice(0, 2000),
      severity,
      fingerprint,
      occurredAt,
    });
  }

  return { firing, ignoredResolved };
}

export function mapSentryPayload(body) {
  const issue = body.data?.issue || null;
  const event = body.data?.event || null;

  const rawService =
    issue?.project?.slug ||
    event?.project ||
    body.project_slug ||
    body.project ||
    '';

  let envTag = body.environment || event?.environment || '';
  if (!envTag && Array.isArray(event?.tags)) {
    const match = event.tags.find((t) => Array.isArray(t) && t[0] === 'environment');
    if (match?.[1]) envTag = match[1];
  }

  const level = issue?.level || event?.level || body.level || 'error';
  const title = String(
    issue?.title || event?.title || body.message || 'Sentry error alert'
  )
    .trim()
    .slice(0, 180);

  const culprit = issue?.culprit || event?.culprit || body.culprit || '';
  const metadataVal = issue?.metadata?.value || event?.metadata?.value || '';
  const link = issue?.web_url || issue?.permalink || event?.web_url || body.url || '';

  const messageParts = [];
  if (metadataVal && metadataVal !== title) messageParts.push(String(metadataVal));
  if (culprit) messageParts.push(`Culprit: ${culprit}`);
  if (body.action) messageParts.push(`Sentry action: ${body.action}`);
  if (link) messageParts.push(`URL: ${link}`);

  const issueId = issue?.shortId || issue?.id || '';
  const eventId = event?.event_id || event?.id || '';

  const occurredRaw = event?.timestamp || issue?.lastSeen || issue?.firstSeen;
  const occurredAt =
    occurredRaw && !Number.isNaN(new Date(occurredRaw).getTime())
      ? new Date(occurredRaw)
      : undefined;

  return {
    serviceSlug: toSlug(rawService),
    environment: normalizeEnvironment(envTag),
    source: 'sentry',
    externalAlertId: eventId ? `sentry-${eventId}`.slice(0, 160) : undefined,
    title: title.length >= 3 ? title : `Sentry: ${title}`,
    message: messageParts.join('\n').slice(0, 2000),
    severity: normalizeSeverity(level),
    fingerprint: issueId ? `sentry-${toSlug(issueId)}` : undefined,
    occurredAt,
  };
}

