import bcrypt from 'bcrypt';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { Alert } from '../src/models/Alert.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Deployment } from '../src/models/Deployment.js';
import { Incident } from '../src/models/Incident.js';
import { Service } from '../src/models/Service.js';
import { User } from '../src/models/User.js';

let mongoServer;
let app;

async function createUserAndToken({ name, email, password = 'Password123!', role = 'engineer' }) {
  const passwordHash = await bcrypt.hash(password, 10);
  await User.create({ name, email, passwordHash, role });
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  return { token: res.body.data.token, user: res.body.data.user };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());
  app = createApp();
}, 60000);

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  await Promise.all([
    AuditLog.deleteMany({}),
    Incident.deleteMany({}),
    Alert.deleteMany({}),
    Deployment.deleteMany({}),
    Service.deleteMany({}),
    User.deleteMany({}),
  ]);
});

describe('Health endpoint', () => {
  it('returns healthy status when database is connected', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe('connected');
  });
});

describe('Authentication and RBAC', () => {
  it('registers a user as engineer even if admin role is passed, and hides passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'New Engineer',
      email: 'eng@example.com',
      password: 'StrongPassword123',
      role: 'admin',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('engineer');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.token).toBeTruthy();
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'First',
      email: 'dup@example.com',
      password: 'StrongPassword123',
    });

    const dup = await request(app).post('/api/v1/auth/register').send({
      name: 'Second',
      email: 'dup@example.com',
      password: 'StrongPassword123',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.success).toBe(false);
  });

  it('rejects invalid password on login with 401', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'StrongPassword123',
    });

    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'alice@example.com',
      password: 'WrongPassword',
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('blocks unauthenticated requests to protected routes', async () => {
    const res = await request(app).get('/api/v1/services');
    expect(res.status).toBe(401);
  });

  it('allows admin to create/update services and forbids engineer', async () => {
    const admin = await createUserAndToken({
      name: 'Admin User',
      email: 'admin@example.com',
      role: 'admin',
    });
    const engineer = await createUserAndToken({
      name: 'Eng User',
      email: 'engineer@example.com',
      role: 'engineer',
    });

    const denied = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${engineer.token}`)
      .send({
        name: 'Billing API',
        slug: 'billing-api',
        criticality: 'high',
        environments: ['production'],
      });
    expect(denied.status).toBe(403);

    const created = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Billing API',
        slug: 'billing-api',
        criticality: 'high',
        environments: ['staging', 'production'],
      });
    expect(created.status).toBe(201);
    const serviceId = created.body.data.service._id;

    const listRes = await request(app)
      .get('/api/v1/services?page=1&limit=10')
      .set('Authorization', `Bearer ${engineer.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.services).toHaveLength(1);
    expect(listRes.body.meta.total).toBe(1);

    const updated = await request(app)
      .patch(`/api/v1/services/${serviceId}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ criticality: 'critical' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.service.criticality).toBe('critical');

    const deactivated = await request(app)
      .delete(`/api/v1/services/${serviceId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.data.service.isActive).toBe(false);
  });
});

describe('Webhooks, deduplication, correlation, and incident lifecycle', () => {
  it('validates webhook secrets and rejects malformed payloads', async () => {
    const noSecret = await request(app).post('/api/v1/webhooks/alerts').send({});
    expect(noSecret.status).toBe(401);

    const badSecret = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-webhook-secret', 'wrong-secret')
      .send({});
    expect(badSecret.status).toBe(401);

    const malformed = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({ severity: 'critical' });
    expect(malformed.status).toBe(400);
    expect(malformed.body.errors.length).toBeGreaterThan(0);
  });

  it('correlates alert with recent successful deployment within window, ignores outside window, and deduplicates', async () => {
    const admin = await createUserAndToken({
      name: 'Admin User',
      email: 'admin@example.com',
      role: 'admin',
    });

    const svc = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        name: 'Payment API',
        slug: 'payment-api',
        criticality: 'critical',
        environments: ['staging', 'production'],
      });
    expect(svc.status).toBe(201);

    const baseTime = new Date('2026-12-30T12:00:00.000Z');
    const sixMinEarlier = new Date(baseTime.getTime() - 6 * 60 * 1000);
    const thirtyMinEarlier = new Date(baseTime.getTime() - 30 * 60 * 1000);

    // Deployment inside window
    const depRes = await request(app)
      .post('/api/v1/webhooks/deployments')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        serviceSlug: 'payment-api',
        environment: 'production',
        version: 'v2.4.0',
        commitSha: 'abc1234',
        actor: 'ci-bot',
        status: 'success',
        deployedAt: sixMinEarlier.toISOString(),
        externalId: 'dep-001',
      });
    expect(depRes.status).toBe(201);

    // Idempotent retry
    const depRetry = await request(app)
      .post('/api/v1/webhooks/deployments')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        serviceSlug: 'payment-api',
        environment: 'production',
        version: 'v2.4.0',
        actor: 'ci-bot',
        status: 'success',
        deployedAt: sixMinEarlier.toISOString(),
        externalId: 'dep-001',
      });
    expect(depRetry.status).toBe(200);
    expect(depRetry.body.data.duplicate).toBe(true);

    // Matching alert
    const alertRes = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        source: 'deploylens-test',
        externalAlertId: 'al-001',
        serviceSlug: 'payment-api',
        environment: 'production',
        title: 'High checkout latency',
        severity: 'critical',
        fingerprint: 'payment-latency',
        occurredAt: baseTime.toISOString(),
      });
    expect(alertRes.status).toBe(201);
    expect(alertRes.body.data.deduplicated).toBe(false);
    expect(alertRes.body.data.incident.correlation).toBeTruthy();
    expect(alertRes.body.data.incident.correlation.deltaMinutes).toBe(6);
    expect(alertRes.body.data.incident.correlation.confidenceLabel).toMatch(/possible/i);

    const incidentId = alertRes.body.data.incident._id;

    // Duplicate fingerprint groups into the same active incident
    const dupAlert = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        source: 'deploylens-test',
        externalAlertId: 'al-002',
        serviceSlug: 'payment-api',
        environment: 'production',
        title: 'High checkout latency',
        severity: 'critical',
        fingerprint: 'payment-latency',
        occurredAt: new Date(baseTime.getTime() + 60000).toISOString(),
      });
    expect(dupAlert.status).toBe(200);
    expect(dupAlert.body.data.deduplicated).toBe(true);
    expect(dupAlert.body.data.incident._id).toBe(incidentId);
    expect(dupAlert.body.data.incident.alertCount).toBe(2);

    // Alert outside correlation window (no match)
    await request(app)
      .post('/api/v1/webhooks/deployments')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        serviceSlug: 'payment-api',
        environment: 'staging',
        version: 'v2.3.0',
        actor: 'ci-bot',
        status: 'success',
        deployedAt: thirtyMinEarlier.toISOString(),
      });

    const noMatchAlert = await request(app)
      .post('/api/v1/webhooks/alerts')
      .set('x-webhook-secret', env.WEBHOOK_SECRET)
      .send({
        serviceSlug: 'payment-api',
        environment: 'staging',
        title: 'Staging error burst',
        severity: 'warning',
        fingerprint: 'staging-errors',
        occurredAt: baseTime.toISOString(),
      });
    expect(noMatchAlert.status).toBe(201);
    expect(noMatchAlert.body.data.incident.correlation).toBeNull();

    // Lifecycle transitions & resolution summary requirement
    const missingSummary = await request(app)
      .patch(`/api/v1/incidents/${incidentId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'resolved' });
    expect(missingSummary.status).toBe(400);

    const ack = await request(app)
      .patch(`/api/v1/incidents/${incidentId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'acknowledged' });
    expect(ack.status).toBe(200);
    expect(ack.body.data.incident.status).toBe('acknowledged');

    const invalidBackward = await request(app)
      .patch(`/api/v1/incidents/${incidentId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'open' });
    expect(invalidBackward.status).toBe(400);

    const note = await request(app)
      .post(`/api/v1/incidents/${incidentId}/notes`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ message: 'Inspecting DB pool saturation after v2.4.0.' });
    expect(note.status).toBe(201);

    const resolved = await request(app)
      .patch(`/api/v1/incidents/${incidentId}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        status: 'resolved',
        resolutionSummary: 'Increased connection pool limit and confirmed latency recovered.',
      });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data.incident.status).toBe('resolved');

    const analytics = await request(app)
      .get('/api/v1/analytics/overview?days=14')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.kpis.totalDeployments).toBe(2);
    expect(analytics.body.data.kpis.correlatedIncidents).toBe(1);
    expect(analytics.body.data.kpis.resolvedIncidents).toBe(1);
  });
});

