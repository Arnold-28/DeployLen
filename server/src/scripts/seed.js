import bcrypt from 'bcrypt';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { Alert } from '../models/Alert.js';
import { AuditLog } from '../models/AuditLog.js';
import { Deployment } from '../models/Deployment.js';
import { Incident } from '../models/Incident.js';
import { Service } from '../models/Service.js';
import { User } from '../models/User.js';
import { ingestAlert } from '../modules/alerts/alerts.service.js';
import { createDeployment } from '../modules/deployments/deployments.service.js';
import {
  addIncidentNote,
  assignIncident,
  transitionIncidentStatus,
} from '../modules/incidents/incidents.service.js';

function minutesAgo(mins) {
  return new Date(Date.now() - mins * 60 * 1000);
}

function daysAgo(days, hoursOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(10 + hoursOffset, Math.floor((days * 17) % 55), 0, 0);
  return d;
}

export async function seedDatabase({ reset = false } = {}) {
  if (reset) {
    await Promise.all([
      AuditLog.deleteMany({}),
      Incident.deleteMany({}),
      Alert.deleteMany({}),
      Deployment.deleteMany({}),
      Service.deleteMany({}),
      User.deleteMany({}),
    ]);
  }

  const existingAdmin = await User.findOne({ email: 'admin@deploylens.dev' });
  if (existingAdmin && !reset) {
    console.log('Database already contains demo data. Skipping seed.');
    return { skipped: true };
  }

  const demoPassword = 'DemoUser@123';
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  const [admin, priya, marcus] = await User.insertMany([
    {
      name: 'Arnold Dsilva',
      email: 'admin@deploylens.dev',
      passwordHash,
      role: 'admin',
    },
    {
      name: 'Priya Nair',
      email: 'engineer@deploylens.dev',
      passwordHash,
      role: 'engineer',
    },
    {
      name: 'Marcus Chen',
      email: 'marcus@deploylens.dev',
      passwordHash,
      role: 'engineer',
    },
  ]);

  const serviceDefs = [
    {
      name: 'Payment API',
      slug: 'payment-api',
      description: 'Core checkout authorization, idempotency ledger and payment gateway adapter.',
      owner: admin._id,
      ownerTeam: 'Payments',
      repositoryUrl: 'https://github.com/example-org/payment-api',
      criticality: 'critical',
      environments: ['development', 'staging', 'production'],
    },
    {
      name: 'Auth Gateway',
      slug: 'auth-gateway',
      description: 'Session validation, token issuance and SSO callback service.',
      owner: priya._id,
      ownerTeam: 'Identity',
      repositoryUrl: 'https://github.com/example-org/auth-gateway',
      criticality: 'critical',
      environments: ['development', 'staging', 'production'],
    },
    {
      name: 'Order Processor',
      slug: 'order-processor',
      description: 'Asynchronous fulfillment state machine and inventory reservation worker.',
      owner: marcus._id,
      ownerTeam: 'Commerce',
      repositoryUrl: 'https://github.com/example-org/order-processor',
      criticality: 'high',
      environments: ['staging', 'production'],
    },
    {
      name: 'Notification Worker',
      slug: 'notification-worker',
      description: 'Transactional dispatch queue for receipts and webhook retries.',
      owner: priya._id,
      ownerTeam: 'Platform',
      repositoryUrl: 'https://github.com/example-org/notification-worker',
      criticality: 'medium',
      environments: ['development', 'staging', 'production'],
    },
    {
      name: 'Search Indexer',
      slug: 'search-indexer',
      description: 'Product catalog delta indexer feeding storefront search queries.',
      owner: marcus._id,
      ownerTeam: 'Discovery',
      repositoryUrl: 'https://github.com/example-org/search-indexer',
      criticality: 'medium',
      environments: ['staging', 'production'],
    },
    {
      name: 'Analytics Pipeline',
      slug: 'analytics-pipeline',
      description: 'Batch aggregation job computing daily reliability and usage rollups.',
      owner: admin._id,
      ownerTeam: 'Data',
      repositoryUrl: 'https://github.com/example-org/analytics-pipeline',
      criticality: 'low',
      environments: ['development', 'production'],
    },
  ];

  const services = await Service.insertMany(serviceDefs);
  const bySlug = Object.fromEntries(services.map((s) => [s.slug, s]));

  // Historical deployments over the past 13 days for rich dashboard charts.
  const historicalDeployments = [
    { slug: 'payment-api', env: 'production', version: 'v2.11.0', sha: '8f3a12c', actor: 'Arnold Dsilva', status: 'success', at: daysAgo(12, 1) },
    { slug: 'auth-gateway', env: 'staging', version: 'v1.8.4', sha: '4d91be0', actor: 'Priya Nair', status: 'success', at: daysAgo(11, 2) },
    { slug: 'order-processor', env: 'production', version: 'v3.2.1', sha: 'a71f0e2', actor: 'Marcus Chen', status: 'failed', at: daysAgo(10, 3) },
    { slug: 'order-processor', env: 'production', version: 'v3.2.2', sha: 'b82c41a', actor: 'Marcus Chen', status: 'success', at: daysAgo(10, 5) },
    { slug: 'notification-worker', env: 'production', version: 'v1.4.0', sha: '91bc2d7', actor: 'Priya Nair', status: 'success', at: daysAgo(9, 1) },
    { slug: 'search-indexer', env: 'staging', version: 'v2.0.3', sha: 'c45e881', actor: 'Marcus Chen', status: 'success', at: daysAgo(8, 2) },
    { slug: 'payment-api', env: 'staging', version: 'v2.12.0-rc1', sha: 'e12d9a4', actor: 'Arnold Dsilva', status: 'success', at: daysAgo(7, 4) },
    { slug: 'analytics-pipeline', env: 'production', version: 'v0.9.5', sha: 'f73a10b', actor: 'Arnold Dsilva', status: 'rolled_back', at: daysAgo(6, 2) },
    { slug: 'auth-gateway', env: 'production', version: 'v1.9.0', sha: '20be55c', actor: 'Priya Nair', status: 'success', at: daysAgo(5, 1) },
    { slug: 'search-indexer', env: 'production', version: 'v2.1.0', sha: '71da349', actor: 'Marcus Chen', status: 'success', at: daysAgo(4, 3) },
    { slug: 'notification-worker', env: 'staging', version: 'v1.5.0', sha: '55ce108', actor: 'Priya Nair', status: 'failed', at: daysAgo(3, 2) },
    { slug: 'order-processor', env: 'production', version: 'v3.3.0', sha: '90ef771', actor: 'Marcus Chen', status: 'success', at: daysAgo(2, 1) },
    { slug: 'payment-api', env: 'production', version: 'v2.12.1', sha: '14ab92f', actor: 'Arnold Dsilva', status: 'success', at: daysAgo(1, 2) },
    { slug: 'analytics-pipeline', env: 'production', version: 'v0.9.6', sha: '67cc30e', actor: 'Arnold Dsilva', status: 'success', at: daysAgo(1, 4) },
  ];

  for (const d of historicalDeployments) {
    await createDeployment(
      {
        serviceId: bySlug[d.slug]._id.toString(),
        environment: d.env,
        version: d.version,
        commitSha: d.sha,
        branch: 'main',
        actor: d.actor,
        status: d.status,
        deployedAt: d.at,
      },
      { source: 'manual', actorUser: admin }
    );
  }

  // Recent deployments designed to correlate clearly with demo alerts.
  await createDeployment(
    {
      serviceId: bySlug['payment-api']._id.toString(),
      environment: 'production',
      version: 'v2.14.0',
      commitSha: 'c9d4e21',
      branch: 'release/2.14',
      actor: 'Arnold Dsilva',
      status: 'success',
      deployedAt: minutesAgo(26),
      notes: 'Simulated release: connection pool tuning for checkout gateway.',
      externalId: 'seed-deploy-payment-v2.14.0',
    },
    { source: 'webhook' }
  );

  await createDeployment(
    {
      serviceId: bySlug['auth-gateway']._id.toString(),
      environment: 'production',
      version: 'v1.9.4',
      commitSha: '3b8a1f0',
      branch: 'main',
      actor: 'Priya Nair',
      status: 'success',
      deployedAt: minutesAgo(58),
      notes: 'Simulated release: JWT cache TTL update.',
      externalId: 'seed-deploy-auth-v1.9.4',
    },
    { source: 'webhook' }
  );

  // Incident 1: Critical, open, correlated with payment-api v2.14.0 (delta ~7 min)
  const inc1Res = await ingestAlert(
    {
      serviceSlug: 'payment-api',
      environment: 'production',
      source: 'deploylens-demo',
      externalAlertId: 'seed-alert-001',
      title: 'Elevated p95 checkout API latency',
      message: 'p95 latency rose above 1,800ms on /v2/charges across 3 consecutive checks.',
      severity: 'critical',
      fingerprint: 'payment-api-production-p95-latency',
      occurredAt: minutesAgo(19),
    },
    { sourceOverride: 'deploylens-demo' }
  );

  // Duplicate alert grouped into Incident 1
  await ingestAlert(
    {
      serviceSlug: 'payment-api',
      environment: 'production',
      source: 'deploylens-demo',
      externalAlertId: 'seed-alert-002',
      title: 'Elevated p95 checkout API latency',
      message: 'Latency threshold breach persisted for another 2 minutes.',
      severity: 'critical',
      fingerprint: 'payment-api-production-p95-latency',
      occurredAt: minutesAgo(15),
    },
    { sourceOverride: 'deploylens-demo' }
  );

  // Incident 2: Warning, investigating, correlated with auth-gateway v1.9.4
  const inc2Res = await ingestAlert(
    {
      serviceSlug: 'auth-gateway',
      environment: 'production',
      source: 'deploylens-demo',
      externalAlertId: 'seed-alert-003',
      title: 'Spike in token refresh retries',
      message: 'Retry ratio reached 4.2% after cache invalidation window.',
      severity: 'warning',
      fingerprint: 'auth-gateway-production-refresh-retries',
      occurredAt: minutesAgo(49),
    },
    { sourceOverride: 'deploylens-demo' }
  );
  await assignIncident(inc2Res.incident._id, { assigneeId: priya._id.toString() }, admin);
  await transitionIncidentStatus(inc2Res.incident._id, { status: 'acknowledged' }, priya);
  await transitionIncidentStatus(inc2Res.incident._id, { status: 'investigating' }, priya);
  await addIncidentNote(
    inc2Res.incident._id,
    { message: 'Checking Redis cache hit rate following the v1.9.4 TTL config change.' },
    priya
  );

  // Incident 3: Info, no deployment match (outside window)
  const inc3Res = await ingestAlert(
    {
      serviceSlug: 'search-indexer',
      environment: 'staging',
      source: 'deploylens-demo',
      externalAlertId: 'seed-alert-004',
      title: 'Indexer queue depth elevated',
      message: 'Backlog briefly exceeded 1,200 pending catalog records during nightly import.',
      severity: 'info',
      fingerprint: 'search-indexer-staging-queue-depth',
      occurredAt: daysAgo(2, 6),
    },
    { sourceOverride: 'deploylens-demo' }
  );
  await assignIncident(inc3Res.incident._id, { assigneeId: marcus._id.toString() }, admin);
  await transitionIncidentStatus(inc3Res.incident._id, { status: 'acknowledged' }, marcus);

  // Incident 4: Resolved incident for MTTR metric
  const inc4Res = await ingestAlert(
    {
      serviceSlug: 'order-processor',
      environment: 'production',
      source: 'deploylens-demo',
      externalAlertId: 'seed-alert-005',
      title: 'Dead-letter queue growth detected',
      message: 'Failed fulfillment retries accumulated after malformed webhook payload.',
      severity: 'critical',
      fingerprint: 'order-processor-production-dlq-growth',
      occurredAt: daysAgo(4, 2),
    },
    { sourceOverride: 'deploylens-demo' }
  );
  await assignIncident(inc4Res.incident._id, { assigneeId: marcus._id.toString() }, admin);
  await transitionIncidentStatus(inc4Res.incident._id, { status: 'investigating' }, marcus);
  await transitionIncidentStatus(
    inc4Res.incident._id,
    {
      status: 'resolved',
      resolutionSummary: 'Replayed valid messages after fixing schema coercion in upstream emitter.',
    },
    marcus
  );
  // Adjust resolvedAt to represent a realistic 34-minute resolution time.
  await Incident.findByIdAndUpdate(inc4Res.incident._id, {
    resolvedAt: new Date(daysAgo(4, 2).getTime() + 34 * 60 * 1000),
  });

  // Incident 5: Second resolved incident for MTTR metric
  const inc5Res = await ingestAlert(
    {
      serviceSlug: 'notification-worker',
      environment: 'production',
      source: 'deploylens-demo',
      externalAlertId: 'seed-alert-006',
      title: 'Webhook delivery timeout burst',
      message: 'Outbound dispatch latency spiked across 3 partner endpoints.',
      severity: 'warning',
      fingerprint: 'notification-worker-production-timeout',
      occurredAt: daysAgo(7, 1),
    },
    { sourceOverride: 'deploylens-demo' }
  );
  await transitionIncidentStatus(
    inc5Res.incident._id,
    {
      status: 'resolved',
      resolutionSummary: 'Partner endpoint recovered; queued deliveries drained normally.',
    },
    priya
  );
  await Incident.findByIdAndUpdate(inc5Res.incident._id, {
    resolvedAt: new Date(daysAgo(7, 1).getTime() + 22 * 60 * 1000),
  });

  console.log(`Seeded DeployLens demo data.`);
  console.log(`  Admin:    admin@deploylens.dev / ${demoPassword}`);
  console.log(`  Engineer: engineer@deploylens.dev / ${demoPassword}`);
  console.log(`  Primary correlated incident: ${inc1Res.incident.incidentKey}`);

  return { skipped: false };
}

if (process.argv[1]?.endsWith('seed.js')) {
  const shouldReset = process.argv.includes('--reset');
  connectDB(env.MONGODB_URI)
    .then(() => seedDatabase({ reset: shouldReset }))
    .then(() => disconnectDB())
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await disconnectDB();
      process.exit(1);
    });
}
