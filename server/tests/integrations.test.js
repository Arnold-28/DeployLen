import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Alert } from '../src/models/Alert.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Deployment } from '../src/models/Deployment.js';
import { Incident } from '../src/models/Incident.js';
import { Service } from '../src/models/Service.js';

let mongoServer;
let app;
const originalFetch = global.fetch;
const originalSlack = env.SLACK_WEBHOOK_URL;
const originalDiscord = env.DISCORD_WEBHOOK_URL;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());
  app = createApp();
}, 60000);

afterAll(async () => {
  global.fetch = originalFetch;
  env.SLACK_WEBHOOK_URL = originalSlack;
  env.DISCORD_WEBHOOK_URL = originalDiscord;
  await disconnectDB();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  env.SLACK_WEBHOOK_URL = '';
  env.DISCORD_WEBHOOK_URL = '';
  await Promise.all([
    AuditLog.deleteMany({}),
    Incident.deleteMany({}),
    Alert.deleteMany({}),
    Deployment.deleteMany({}),
    Service.deleteMany({}),
  ]);
  await Service.create({
    name: 'Payment API',
    slug: 'payment-api',
    criticality: 'critical',
    environments: ['staging', 'production'],
  });
});

afterEach(() => {
  global.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('Monitoring webhook adapters', () => {
  it('ingests firing Alertmanager alerts, ignores resolved ones, and correlates deployments', async () => {
    const svc = await Service.findOne({ slug: 'payment-api' });
    const alertTime = new Date('2026-12-30T12:00:00.000Z');
    await Deployment.create({
      service: svc._id,
      environment: 'production',
      version: 'v4.0.0',
      actor: 'gha-bot',
      status: 'success',
      deployedAt: new Date(alertTime.getTime() - 5 * 60 * 1000),
    });

    const res = await request(app)
      .post('/api/v1/webhooks/alerts/alertmanager')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        receiver: 'deploylens',
        status: 'firing',
        commonLabels: { environment: 'production' },
        alerts: [
          {
            status: 'firing',
            fingerprint: 'am-fp-001',
            labels: {
              alertname: 'HighLatency',
              service: 'payment-api',
              severity: 'critical',
            },
            annotations: {
              summary: 'Checkout latency above SLA',
              description: 'p95 > 1200ms',
            },
            startsAt: alertTime.toISOString(),
          },
          {
            status: 'resolved',
            fingerprint: 'am-fp-002',
            labels: {
              alertname: 'RecoveredAlert',
              service: 'payment-api',
              severity: 'warning',
            },
          },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.ingested).toBe(1);
    expect(res.body.data.ignoredResolved).toBe(1);
    expect(res.body.data.results[0].hasDeploymentMatch).toBe(true);
  });

  it('ingests Sentry webhook payloads and deduplicates repeat issues', async () => {
    const payload = {
      action: 'triggered',
      data: {
        issue: {
          id: '12345',
          shortId: 'PAY-42',
          title: 'DB connection pool exhausted',
          culprit: 'POST /checkout',
          level: 'error',
          project: { slug: 'payment-api' },
          web_url: 'https://sentry.example.com/issues/12345/',
        },
        event: {
          event_id: 'evt-1',
          environment: 'production',
          level: 'error',
        },
      },
    };

    const first = await request(app)
      .post('/api/v1/webhooks/alerts/sentry')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send(payload);
    expect(first.status).toBe(201);
    expect(first.body.data.incident.severity).toBe('critical');
    expect(first.body.data.incident.fingerprint).toBe('sentry-pay-42');

    const second = await request(app)
      .post('/api/v1/webhooks/alerts/sentry')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        ...payload,
        data: { ...payload.data, event: { ...payload.data.event, event_id: 'evt-2' } },
      });
    expect(second.status).toBe(200);
    expect(second.body.data.deduplicated).toBe(true);
    expect(second.body.data.incident.alertCount).toBe(2);
  });

  it('rejects malformed adapter payloads and exposes notification config flags safely', async () => {
    const badSentry = await request(app)
      .post('/api/v1/webhooks/alerts/sentry')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({ action: 'created' });
    expect(badSentry.status).toBe(400);

    env.SLACK_WEBHOOK_URL = 'https://hooks.slack.com/services/T1/B1/SECRET';
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.data.notifications.slackConfigured).toBe(true);
    expect(health.body.data.notifications.discordConfigured).toBe(false);
    expect(JSON.stringify(health.body)).not.toContain('SECRET');
  });
});

describe('Slack and Discord critical incident notifications', () => {
  it('sends Slack and Discord webhooks only on new critical incidents, not duplicates or warnings', async () => {
    env.SLACK_WEBHOOK_URL = 'https://hooks.slack.com/services/T0/B0/TEST';
    env.DISCORD_WEBHOOK_URL = 'https://discord.com/api/webhooks/123/TEST';

    const calls = [];
    global.fetch = vi.fn().mockImplementation(async (url, opts) => {
      calls.push({ url, body: JSON.parse(opts.body) });
      return { ok: true, status: 200 };
    });

    // Warning incident -> no notification
    await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        serviceSlug: 'payment-api',
        environment: 'production',
        title: 'Minor disk warning',
        severity: 'warning',
        fingerprint: 'disk-warn',
      });
    expect(calls).toHaveLength(0);

    // New critical incident -> notifies Slack + Discord
    const crit = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        serviceSlug: 'payment-api',
        environment: 'production',
        title: 'Checkout outage',
        severity: 'critical',
        fingerprint: 'checkout-outage',
      });
    expect(crit.status).toBe(201);
    expect(calls).toHaveLength(2);
    expect(calls.some((c) => c.url.includes('slack.com'))).toBe(true);
    expect(calls.some((c) => c.url.includes('discord.com'))).toBe(true);

    const auditLogs = await AuditLog.find({
      entityId: crit.body.data.incident._id,
      action: 'incident.notification_sent',
    });
    expect(auditLogs).toHaveLength(1);

    // Duplicate repeat alert -> must NOT spam Slack/Discord again
    await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        serviceSlug: 'payment-api',
        environment: 'production',
        title: 'Checkout outage',
        severity: 'critical',
        fingerprint: 'checkout-outage',
      });
    expect(calls).toHaveLength(2);
  });

  it('does not fail alert ingestion when Slack webhook returns an error', async () => {
    env.SLACK_WEBHOOK_URL = 'https://hooks.slack.com/services/T0/B0/FAIL';
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });

    const res = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        serviceSlug: 'payment-api',
        environment: 'production',
        title: 'API down',
        severity: 'critical',
        fingerprint: 'api-down',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.notifications.attempted).toBe(true);
    expect(res.body.data.notifications.results[0].sent).toBe(false);
  });
});

