<div align="center">

# DeployLens

**Release Reliability & Incident Correlation Console**

A full-stack MERN operations dashboard that unifies service inventory, deployment tracking, alert deduplication, heuristic deployment-to-incident correlation, monitoring webhook adapters, and critical incident notifications.

[![CI](https://github.com/Arnold-28/DeployLen/actions/workflows/ci.yml/badge.svg)](https://github.com/Arnold-28/DeployLen/actions/workflows/ci.yml)
![Stack](https://img.shields.io/badge/Stack-MERN-2563EB?style=flat-square)
![Node](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![MongoDB](https://img.shields.io/badge/MongoDB-7%2F8-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)

[Quick Start](#-quick-start) · [Architecture](#-architecture) · [Features](#-key-features) · [Integrations](#-integrations--notifications) · [API Reference](docs/API.md) · [Testing](#-testing--verification)

</div>

---

> **Status:** Locally verified MVP (lint, 18 automated unit/API/UI integration tests, production build, GitHub Actions CI, and Docker Compose stack)  
> **Repository:** [github.com/Arnold-28/DeployLen](https://github.com/Arnold-28/DeployLen)  
> **Live Demo:** `[Add deployed application URL once hosted]`  
> **Walkthrough Video:** `[Add short demo video URL once recorded]`

## Why DeployLens?

When an alert fires, the first question every on-call team asks is: *"Did a recent deployment happen right before this?"*

DeployLens answers that question in one calm operations console. It records application services, deployment events, and incoming alerts. Whenever an alert arrives, the API checks whether a **successful** deployment for the same service and environment occurred within `CORRELATION_WINDOW_MINUTES` (default: `15`) before the alert timestamp, surfacing it as a **possible recent deployment match** for human investigation.

> **Honest Correlation Notice:** Time-window matching is a **heuristic lead**, *not* proof of causation or automated root-cause analysis.

---

## Architecture

```mermaid
flowchart LR
    subgraph Sources["External & Demo Sources"]
        GHA["GitHub Actions / CI"]
        AM["Prometheus Alertmanager"]
        SN["Sentry Webhooks"]
        UI_IN["Manual / Demo UI"]
    end

    subgraph API["DeployLens Express API (Node.js)"]
        WH["Webhook Auth & Adapters\n(timingSafeEqual + Zod)"]
        DEDUP["Alert Deduplication\n(service + env + fingerprint)"]
        CORR["Time-Window Correlator\n(default: 15 min)"]
        NOTIF["Critical Notifier\n(new critical only)"]
    end

    DB[("MongoDB\n(Mongoose 8)")]
    SLACK["Slack / Discord\nWebhooks"]
    CLIENT["React 18 Console\n(Vite + Tailwind + TanStack Query)"]

    GHA -->|"POST /webhooks/deployments"| WH
    AM -->|"POST /webhooks/alerts/alertmanager"| WH
    SN -->|"POST /webhooks/alerts/sentry"| WH
    UI_IN -->|"JWT Auth"| API
    WH --> DEDUP
    DEDUP --> CORR
    CORR --> DB
    CORR -->|"Critical incident opened"| NOTIF
    NOTIF --> SLACK
    CLIENT <-->|"REST API (/api/v1)"| API
    DB <--> CLIENT
```

---

## Key Features

| Module | Capabilities |
|---|---|
| **Auth & RBAC** | Self-registration (always `engineer`), sign-in, session restoration (`/api/v1/auth/me`), bcrypt hashing, JWT auth, server-side RBAC (`admin` manages services; both roles handle deployments, alerts, and incidents). |
| **Service Catalog** | Searchable, filterable, paginated inventory; admin creation dialog; detail view with recent deployments/incidents; criticality updates; soft deactivation. |
| **Deployment Tracking** | Manual recording, protected webhook ingestion (`x-webhook-secret`) with `externalId` idempotency, filtering by search/service/environment/status. |
| **Alert Intake & Correlation** | Demo alert simulator + generic/Alertmanager/Sentry webhooks, fingerprint deduplication into active incidents, configurable time-window correlation against latest successful deploy. |
| **Incident Lifecycle** | Enforced status transitions (`open` → `acknowledged` → `investigating` → `resolved`), required resolution summary before closing, assignee picker, investigation notes, full audit timeline. |
| **Critical Notifications** | Automatic Slack Block Kit & Discord embed alerts when a **new** `critical` incident opens (ignores warnings and deduplicated repeat alerts); delivery outcomes logged in audit timeline. |
| **Analytics & Activity** | Database-backed KPI cards (active incidents, critical count, deployments, failure rate, MTTR), Recharts visualizations, date/env/service filters, paginated audit log. |
| **CI/CD & Docker** | Ready-to-use GitHub Actions CI, reusable deployment reporter workflow, and one-command `docker-compose.yml` (MongoDB 7 + Express API + Nginx-served React UI). |

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 6, React Router 7, Tailwind CSS 3, Radix UI (shadcn/ui style), lucide-react, Sonner |
| **State & Forms** | TanStack Query 5, Axios, React Hook Form, Zod |
| **Charts & Dates** | Recharts, date-fns |
| **Backend** | Node.js (ES modules), Express 4, Helmet, CORS, express-rate-limit, Zod |
| **Database** | MongoDB 7/8, Mongoose 8 |
| **Security** | `bcrypt`, `jsonwebtoken`, `crypto.timingSafeEqual` webhook verification |
| **Testing & CI** | Vitest, Supertest, `mongodb-memory-server`, React Testing Library, GitHub Actions |
| **Containers** | Docker, Docker Compose, Nginx 1.27 |

---

## Quick Start

### Option 1: One-Command Docker Compose (Recommended)

Requires Docker Desktop / Docker Engine with Compose:

```bash
git clone https://github.com/Arnold-28/DeployLen.git
cd DeployLen
docker compose up --build
```

- **Console UI:** http://localhost:8080 *(Nginx serves React build and proxies `/api` to the API)*
- **API Health:** http://localhost:5000/api/v1/health
- **Seed demo data into MongoDB:**

```bash
docker compose exec server node src/scripts/seed.js
```

> Override `JWT_SECRET`, `WEBHOOK_SECRET`, `SLACK_WEBHOOK_URL`, or `DISCORD_WEBHOOK_URL` via environment variables or a root `.env` file before running in any shared environment.

### Option 2: Local Node.js Development

**Prerequisites:** Node.js `>= 18` (verified with `v22.14.0`), npm `>= 9`, and a reachable MongoDB instance (local or Atlas).

```bash
# 1. Install server & client dependencies
npm run install:all

# 2. Create server/.env from server/.env.example and set strong random secrets
cp server/.env.example server/.env

# 3. Seed demo services, accounts, deployments, and incidents
npm run seed

# 4. Run API (Terminal 1) and UI (Terminal 2)
npm run dev:server
npm run dev:client
```

### Seeded Demo Accounts

| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@deploylens.dev` | `DemoUser@123` |
| **Engineer** | `engineer@deploylens.dev` | `DemoUser@123` |

Pass `--reset` (`node server/src/scripts/seed.js --reset`) to wipe and re-seed demo records.

---

## Environment Variables

Reference template: [`.env.example`](.env.example) and [`server/.env.example`](server/.env.example).

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | Runtime mode (`development` / `test` / `production`) |
| `PORT` | `5000` | Express API port |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/deploylens` | MongoDB connection string |
| `JWT_SECRET` | *(required in prod)* | Secret for signing JWTs (min 16 chars) |
| `JWT_EXPIRES_IN` | `1d` | JWT expiration window |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin(s), comma-separated |
| `APP_BASE_URL` | `http://localhost:5173` | Base UI URL used in Slack/Discord incident links |
| `WEBHOOK_SECRET` | *(required in prod)* | Shared secret for `x-webhook-secret` header |
| `CORRELATION_WINDOW_MINUTES` | `15` | Lookback window for recent successful deploy matches |
| `SLACK_WEBHOOK_URL` | *(optional)* | Incoming Slack webhook for new `critical` incidents |
| `DISCORD_WEBHOOK_URL` | *(optional)* | Incoming Discord webhook for new `critical` incidents |

---

## Integrations & Notifications

Plug DeployLens into a real repository in under 2 minutes — see full setup instructions in [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md).

| Integration | Endpoint / File | Details |
|---|---|---|
| **GitHub Actions (Deployments)** | [`.github/workflows/notify-deploylens.yml`](.github/workflows/notify-deploylens.yml) | Reports commit SHA, branch, actor, version, and status with idempotent `externalId`. |
| **Generic Deployment Webhook** | `POST /api/v1/webhooks/deployments` | Protected by `x-webhook-secret`; deduplicates retries by `externalId`. |
| **Generic Alert Webhook** | `POST /api/v1/webhooks/alerts` | Protected by `x-webhook-secret`; deduplicates by `service + env + fingerprint`. |
| **Prometheus Alertmanager** | `POST /api/v1/webhooks/alerts/alertmanager` | Ingests `firing` alerts, ignores `resolved`. Sample: [`alertmanager-sample.json`](docs/integrations/alertmanager-sample.json). |
| **Sentry Webhooks** | `POST /api/v1/webhooks/alerts/sentry` | Maps `data.issue` / `data.event` payloads. Sample: [`sentry-sample.json`](docs/integrations/sentry-sample.json). |
| **Slack / Discord Alerts** | `SLACK_WEBHOOK_URL` / `DISCORD_WEBHOOK_URL` | Fires **only** when a new `critical` incident opens; safe booleans exposed on `/health` and Settings UI. |

Full REST endpoint specification: [`docs/API.md`](docs/API.md) · Database schema: [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md)

---

## Project Structure

```text
deploylen/
├── .github/workflows/
│   ├── ci.yml                      # Lint, server/client tests, and Vite build on push/PR
│   └── notify-deploylens.yml       # Copy-paste GitHub Actions deploy webhook workflow
├── client/
│   ├── src/
│   │   ├── app/                    # Router, QueryClient, protected routes
│   │   ├── components/             # common/, layout/ (AppShell), ui/ (Radix primitives)
│   │   ├── features/auth/          # AuthContext & session management
│   │   ├── lib/                    # Axios client, constants, formatting helpers
│   │   ├── pages/                  # Login, Dashboard, Services, Deployments, Incidents, Activity, Settings
│   │   └── pages/pages.integration.test.jsx
│   ├── Dockerfile                  # Multi-stage Vite build -> Nginx 1.27
│   └── nginx.conf                  # SPA fallback + /api reverse proxy
├── server/
│   ├── src/
│   │   ├── config/                 # Zod env validation & Mongoose connection
│   │   ├── middleware/             # Auth, RBAC, webhook secret, Zod validator, error handler
│   │   ├── models/                 # User, Service, Deployment, Alert, Incident, AuditLog, Counter
│   │   ├── modules/                # auth, services, deployments, alerts, incidents, webhooks, analytics
│   │   ├── scripts/seed.js         # Seed demo data (--reset to wipe and re-seed)
│   │   └── utils/                  # notifications (Slack/Discord), audit, apiResponse, resolveService
│   ├── tests/
│   │   ├── api.test.js             # Auth, RBAC, correlation, dedupe, lifecycle tests
│   │   └── integrations.test.js    # Alertmanager, Sentry, Slack/Discord notification tests
│   └── Dockerfile
├── docs/
│   ├── API.md
│   ├── DATA_MODEL.md
│   ├── INTEGRATIONS.md
│   └── integrations/               # Sample Alertmanager & Sentry JSON payloads
├── docker-compose.yml              # One-command MongoDB + API + UI stack
├── .env.example
└── README.md
```

---

## Testing & Verification

Run all checks from the repository root:

```bash
npm run lint
npm test
npm run build
```

### Verified Local Results

| Check | Command | Result |
|---|---|---|
| Server ESLint | `npm --prefix server run lint` | Pass (`0` errors, `0` warnings) |
| Client ESLint | `npm --prefix client run lint` | Pass (`0` errors, `2` pre-existing fast-refresh warnings) |
| Backend API & Integration Tests | `npm --prefix server test` | **13 / 13 passed** (`api.test.js` + `integrations.test.js`) |
| Frontend Unit & Integration Tests | `npm --prefix client test` | **5 / 5 passed** (`StatusBadges.test.jsx` + `pages.integration.test.jsx`) |
| Production Client Build | `npm --prefix client run build` | Pass (`vite build` succeeded) |

---

## Security Considerations

- Passwords stored as `bcrypt` hashes (`select: false` and stripped in `toJSON`).
- Public registration strictly assigns the `engineer` role regardless of request payload.
- Server-side RBAC restricts service creation, editing, and deactivation to `admin`.
- Webhook secrets verified with `crypto.timingSafeEqual` and rate-limited (`60 req/min`).
- Notification webhook URLs are never exposed in API responses (only `slackConfigured` / `discordConfigured` booleans).
- All payloads validated with Zod before database writes.
- Production startup exits immediately if `JWT_SECRET` or `WEBHOOK_SECRET` is missing; stack traces are hidden in production errors.
- `.env` files are ignored by `.gitignore`.

---

## Screenshots

Capture screenshots after running `docker compose up --build` (or local dev) + seeding demo data, and save them under `docs/screenshots/`:

- `docs/screenshots/dashboard.png`
- `docs/screenshots/services.png`
- `docs/screenshots/deployments.png`
- `docs/screenshots/incidents.png`
- `docs/screenshots/incident-detail.png`
- `docs/screenshots/mobile.png`

---

## Roadmap & Known Limitations

- Correlation is a time-and-service heuristic — future versions can factor in commit diffs, service dependencies, and error-rate baselines.
- Live UI refresh uses polling (`30s`) rather than WebSockets / Server-Sent Events.
- No live cloud provider or OAuth SSO integration yet.
- Remove or rotate seeded demo credentials before exposing publicly.

---

## Author

**Arnold Dsilva**  
GitHub: [@Arnold-28](https://github.com/Arnold-28)  
Repository: [DeployLen](https://github.com/Arnold-28/DeployLen)
