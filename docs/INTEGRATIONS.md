# Plugging DeployLens Into a Real Repo (2-Minute Guide)

All webhook endpoints require the `x-webhook-secret` header matching `WEBHOOK_SECRET` in `server/.env`.

## 1. GitHub Actions Deployment Reporter

Copy [`.github/workflows/notify-deploylens.yml`](../.github/workflows/notify-deploylens.yml) into your application repo and set:

- **Repository Variable `DEPLOYLENS_URL`** — e.g. `https://deploylens.example.com`
- **Repository Variable `DEPLOYLENS_SERVICE_SLUG`** — e.g. `payment-api`
- **Repository Secret `DEPLOYLENS_WEBHOOK_SECRET`** — matches `WEBHOOK_SECRET`

Deployments sent via GitHub Actions include `externalId: gha-<run_id>-<attempt>`, so retries are automatically idempotent.

## 2. Prometheus Alertmanager Adapter

Endpoint: `POST /api/v1/webhooks/alerts/alertmanager`

- Automatically filters to `status: "firing"` alerts (ignores `resolved` entries).
- Reads service slug from `labels.service`, `labels.service_slug`, `labels.app`, or `labels.job`.
- Maps severities (`critical`/`fatal`/`page`/`error` → `critical`, `warning`/`warn` → `warning`, else `info`).

Test with the bundled sample payload:

```bash
curl -X POST http://localhost:5000/api/v1/webhooks/alerts/alertmanager \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: YOUR_WEBHOOK_SECRET" \
  -d @docs/integrations/alertmanager-sample.json
```

## 3. Sentry Webhook Adapter

Endpoint: `POST /api/v1/webhooks/alerts/sentry`

- Accepts Sentry `data.issue` and/or `data.event` webhook payloads.
- Reads service slug from `data.issue.project.slug` or `project_slug`.
- Uses `sentry-<shortId>` as the fingerprint for automatic deduplication.

Test with the bundled sample payload:

```bash
curl -X POST http://localhost:5000/api/v1/webhooks/alerts/sentry \
  -H "Content-Type: application/json" \
  -H "x-webhook-secret: YOUR_WEBHOOK_SECRET" \
  -d @docs/integrations/sentry-sample.json
```

## 4. Slack & Discord Critical Incident Notifications

Set either or both optional variables in `server/.env`:

```env
APP_BASE_URL=http://localhost:5173
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/T000/B000/XXXX
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/0000/XXXX
```

When a **new** `critical` incident is created (duplicate repeat alerts do **not** re-notify), DeployLens sends a formatted Slack Block Kit message and/or Discord embed containing the incident key, service, environment, heuristic deployment correlation match, and direct link to investigate. Delivery outcomes are recorded in the incident audit timeline.

