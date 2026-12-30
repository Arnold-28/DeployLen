# DeployLens REST API Reference

Base URL: `http://localhost:5000/api/v1`

## Response envelope

Success:

```json
{
  "success": true,
  "message": "Deployment recorded",
  "data": {},
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPrevPage": false
  }
}
```

Error:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "version", "message": "Version is required" }]
}
```

## Authentication

Protected endpoints expect `Authorization: Bearer <JWT>`.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | API and database health plus correlation window |
| `POST` | `/auth/register` | Public | Register a new `engineer` account (ignores client-supplied `role`) |
| `POST` | `/auth/login` | Public | Authenticate and return `{ user, token }` |
| `GET` | `/auth/me` | JWT | Return current authenticated user |
| `GET` | `/auth/users` | JWT | List team members for incident assignment |

## Services

| Method | Endpoint | Auth | Query / Body |
|---|---|---|---|
| `GET` | `/services` | JWT | `page`, `limit`, `search`, `criticality`, `environment`, `isActive`, `sort` |
| `GET` | `/services/:id` | JWT | Returns service, last 10 deployments, last 10 incidents |
| `POST` | `/services` | JWT (`admin`) | `name`, `slug` (optional), `description`, `ownerTeam`, `repositoryUrl`, `criticality`, `environments` |
| `PATCH` | `/services/:id` | JWT (`admin`) | Partial update |
| `DELETE` | `/services/:id` | JWT (`admin`) | Soft-deactivates (`isActive = false`) |

## Deployments

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/deployments` | JWT | Filters: `page`, `limit`, `search`, `service`, `environment`, `status`, `from`, `to` |
| `GET` | `/deployments/:id` | JWT | Deployment detail |
| `POST` | `/deployments` | JWT | Record a manual deployment |
| `POST` | `/webhooks/deployments` | `x-webhook-secret` | Ingest CI/CD deployment event (idempotent by `externalId`) |

## Alerts & Incidents

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/alerts` | JWT | Filters: `page`, `limit`, `service`, `environment`, `severity` |
| `POST` | `/alerts` | JWT | Submit a manual/demo alert (deduplicates & correlates) |
| `POST` | `/webhooks/alerts` | `x-webhook-secret` | Ingest monitoring alert (deduplicates & correlates; idempotent by `externalAlertId`) |
| `POST` | `/webhooks/alerts/alertmanager` | `x-webhook-secret` | Prometheus Alertmanager webhook adapter (ingests `firing` alerts, ignores `resolved`) |
| `POST` | `/webhooks/alerts/sentry` | `x-webhook-secret` | Sentry issue/event webhook adapter (maps project slug, level, and fingerprint) |
| `GET` | `/incidents` | JWT | Filters: `page`, `limit`, `search`, `status` (`active` or state), `severity`, `environment`, `service`, `assignee`, `correlated` |
| `GET` | `/incidents/:id` | JWT | Returns incident, linked alerts, correlated deployment, and audit timeline |
| `PATCH` | `/incidents/:id/status` | JWT | Transition status (`open` → `acknowledged` → `investigating` → `resolved`); requires `resolutionSummary` when resolving |
| `PATCH` | `/incidents/:id/assignee` | JWT | Assign or unassign (`assigneeId: string | null`) |
| `POST` | `/incidents/:id/notes` | JWT | Append an investigation note to the audit timeline |

## Analytics & Activity

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/analytics/overview` | JWT | Filters: `days` (1–90), `environment`, `service`. Returns KPIs, chart arrays, recent incidents/deployments, and activity |
| `GET` | `/analytics/activity` | JWT | Paginated audit log (`page`, `limit`, `entityType`) |

