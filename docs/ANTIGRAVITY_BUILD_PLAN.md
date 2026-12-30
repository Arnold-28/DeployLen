# DeployLens — Antigravity Build Plan

> **Project:** DeployLens — Release Reliability & Incident Correlation Console  
> **Stack:** MongoDB, Express.js, React.js, Node.js (MERN)  
> **Target:** A polished, demonstrable internship-assessment MVP  
> **Scope rule:** Build five complete workflows well. Do not add Kubernetes, real cloud provisioning, billing integrations, AI root-cause claims, or microservices to this MVP.

## 1. Product definition

DeployLens helps a small engineering team understand whether an application alert may be related to a recent deployment. It records services, deployment events and incoming alerts, groups duplicate alerts, correlates alerts with recent deployments, and gives engineers an incident workflow and reliability dashboard.

It is an independent learning prototype inspired by common DevOps workflows. It is not a Frigga product, does not integrate with Frigga systems, and does not prove that a deployment caused an incident. Correlation is a time-and-service-based lead for human investigation.

### Problem statement

Teams often inspect deployment history and monitoring alerts in separate places. When an alert fires after a release, engineers need to manually connect the service, environment, event time and release history. DeployLens puts this evidence in one workflow.

### Five core features

1. **Authentication and role-based access**
   - Sign in with email and password.
   - Passwords hashed with bcrypt.
   - JWT-protected APIs.
   - Roles: `admin` and `engineer`.
   - Admin can manage users/services; engineers can view services and work on incidents.

2. **Service catalog**
   - Create, edit and view services.
   - Fields: name, slug, description, owner, repository URL (optional), criticality, environments and active state.
   - Service detail page shows recent deployments and incidents.

3. **Deployment tracking**
   - Create a deployment manually from the UI or send one through a protected webhook.
   - Fields: service, environment, version, commit SHA, branch, actor, status, deployedAt and optional release URL.
   - Deployment history with filters for service, environment, status and date.
   - Timeline clearly distinguishes successful, failed and rolled-back deployments.

4. **Alert intake, correlation and incident lifecycle**
   - Create a test alert from the UI or ingest it through a protected webhook.
   - Fields: source, external alert ID, service, environment, title, message, severity, fingerprint and occurredAt.
   - Deduplicate repeated active alerts by fingerprint and service/environment.
   - When an alert arrives, look for the latest deployment for the same service/environment within the preceding 15 minutes (make this configurable).
   - Store a `correlation` object containing the candidate deployment, time difference and explanation.
   - Label this **“recent deployment match”**, never “confirmed root cause”.
   - Incident states: `open` → `acknowledged` → `investigating` → `resolved`.
   - Record assignment, status changes, notes and resolution summary in an incident timeline/audit log.

5. **Reliability dashboard and reports**
   - KPI cards: active incidents, critical incidents, deployments in the selected period, deployment failure rate and mean time to resolution (MTTR).
   - Charts: deployments by day/status and incidents by severity/status.
   - Recent incidents and recent deployments tables.
   - Date range, service and environment filters.
   - Use seeded demo records so the dashboard is useful immediately after setup.

## 2. Explicit non-goals for the assessment MVP

- No actual cloud infrastructure changes or deployment execution.
- No Kubernetes cluster access.
- No real Prometheus/Grafana/Datadog integration.
- No Slack, WhatsApp, SMS or email alert delivery.
- No AI-generated root cause or unsupported predictive claims.
- No multi-tenant billing or subscription system.
- No microservices. Keep one Express API and one MongoDB database.

Use realistic seeded data and clearly label demo/simulated events in the UI and README. The webhook endpoints themselves must work.

## 3. Recommended stack and libraries

### Frontend

- React + Vite
- React Router
- Tailwind CSS
- shadcn/ui (Radix UI primitives)
- lucide-react icons
- TanStack Query for server state, caching and invalidation
- Axios for HTTP requests
- React Hook Form + Zod for forms and client-side validation
- Recharts for charts
- date-fns for date formatting
- Sonner for toast notifications

### Backend

- Node.js with Express
- MongoDB Atlas or local MongoDB
- Mongoose
- JWT authentication and bcrypt password hashing
- Zod for request validation
- helmet, cors and express-rate-limit
- pino or a small structured logger
- dotenv
- Vitest + Supertest for API tests
- mongodb-memory-server for isolated database tests (if it installs reliably)

### Quality tools

- ESLint and Prettier
- Git with small, meaningful commits
- Postman or Bruno for manual API verification
- Browser testing through Antigravity's browser workflow where available

Pin package versions through the lockfile. Do not install packages just because an AI agent suggests them; ask it to explain why each dependency is needed.

## 4. High-level architecture

```text
React SPA (Vite)
  ├── Pages / layouts / reusable UI
  ├── TanStack Query
  └── Axios API client
          |
          | HTTPS / JSON
          v
Express REST API
  ├── Authentication + RBAC middleware
  ├── Request validation
  ├── Service controller
  ├── Deployment controller + webhook
  ├── Alert controller + webhook
  ├── Incident/correlation service
  ├── Analytics controller
  └── Central error handler
          |
          v
MongoDB (Mongoose)
  ├── User
  ├── Service
  ├── Deployment
  ├── Alert
  ├── Incident
  └── AuditLog
```

### Suggested repository structure

```text
deploylens/
├── client/
│   ├── public/
│   └── src/
│       ├── app/                 # router, providers, query client
│       ├── assets/
│       ├── components/
│       │   ├── layout/          # AppShell, Sidebar, Topbar
│       │   ├── common/          # PageHeader, EmptyState, ErrorState
│       │   ├── dashboard/       # KPI cards, charts, activity feed
│       │   ├── services/        # service form, table, status
│       │   ├── deployments/    # deployment table, timeline, form
│       │   ├── incidents/      # incident table, detail, timeline
│       │   └── ui/              # generated shadcn/ui components
│       ├── features/            # feature-specific hooks and API functions
│       ├── lib/                 # axios, utils, constants
│       ├── pages/
│       ├── styles/
│       └── main.jsx
├── server/
│   ├── src/
│   │   ├── config/              # database and environment config
│   │   ├── middleware/          # auth, role, validation, error handler
│   │   ├── models/
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── services/
│   │   │   ├── deployments/
│   │   │   ├── alerts/
│   │   │   ├── incidents/
│   │   │   └── analytics/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   └── tests/
├── docs/
│   ├── API.md
│   ├── DATA_MODEL.md
│   └── CODE0_ACTIVITY_LOG.md
├── .gitignore
├── .env.example
├── README.md
└── package.json                # optional root scripts
```

Do not create every folder empty on day one. Add folders as features are implemented.

## 5. Data model plan

### User

- `name` (required)
- `email` (required, unique, lowercase)
- `passwordHash` (required, never returned from API)
- `role` (`admin` or `engineer`)
- timestamps

### Service

- `name`, `slug` (unique), `description`
- `owner` (User reference or owner display name)
- `repositoryUrl` (optional)
- `criticality` (`low`, `medium`, `high`, `critical`)
- `environments` (array, e.g. `development`, `staging`, `production`)
- `isActive`
- timestamps

### Deployment

- `service` (Service reference)
- `environment`, `version`, `commitSha`, `branch`, `actor`
- `status` (`started`, `success`, `failed`, `rolled_back`)
- `deployedAt`, `completedAt` (optional)
- `releaseUrl` (optional)
- `source` (`manual` or `webhook`)
- `externalId` (optional idempotency key)
- timestamps

### Alert

- `service`, `environment`, `source`
- `externalAlertId` (optional)
- `title`, `message`, `severity` (`info`, `warning`, `critical`)
- `fingerprint`, `occurredAt`, `lastSeenAt`, `occurrenceCount`
- `incident` (Incident reference, optional)
- timestamps

### Incident

- `incidentKey` (unique human-readable ID, e.g. `INC-000123`)
- `title`, `summary`, `service`, `environment`, `severity`
- `status` (`open`, `acknowledged`, `investigating`, `resolved`)
- `assignee` (User reference, optional)
- `alerts` (Alert references)
- `correlation`: `{ deployment, matchedAt, deltaMinutes, reason, confidenceLabel }`
- `openedAt`, `acknowledgedAt`, `resolvedAt` (optional)
- `resolutionSummary` (required before resolving)
- timestamps

### AuditLog

- `actor` (User reference, nullable for webhook/system events)
- `entityType`, `entityId`, `action`
- `message`, `metadata`
- `createdAt`

Add indexes for common filters: service/environment/date on deployments; service/environment/fingerprint on alerts; status/severity/openedAt on incidents. Verify index definitions against actual query shapes.

## 6. API contract

Use a consistent response envelope:

```json
{
  "success": true,
  "message": "Deployment created",
  "data": {},
  "meta": {}
}
```

For errors:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "service", "message": "Service is required" }]
}
```

### Main endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/auth/register` | Create account (restrict public role assignment) |
| POST | `/api/v1/auth/login` | Login and issue JWT |
| GET | `/api/v1/auth/me` | Current user |
| GET/POST | `/api/v1/services` | List/create services |
| GET/PATCH/DELETE | `/api/v1/services/:id` | Read/update/deactivate service |
| GET/POST | `/api/v1/deployments` | List/create deployment |
| GET | `/api/v1/deployments/:id` | Deployment details |
| POST | `/api/v1/webhooks/deployments` | Ingest deployment event with webhook secret |
| GET/POST | `/api/v1/alerts` | List/create test alerts |
| POST | `/api/v1/webhooks/alerts` | Ingest alert with webhook secret |
| GET | `/api/v1/incidents` | List/filter incidents |
| GET | `/api/v1/incidents/:id` | Incident details and timeline |
| PATCH | `/api/v1/incidents/:id/status` | Transition incident status |
| PATCH | `/api/v1/incidents/:id/assignee` | Assign incident |
| POST | `/api/v1/incidents/:id/notes` | Add investigation note |
| GET | `/api/v1/analytics/overview` | Dashboard metrics and chart data |
| GET | `/api/v1/health` | Health/readiness endpoint |

Use pagination (`page`, `limit`), sorting and allowlisted filters for all list endpoints. Return a stable pagination object in `meta`.

## 7. Correlation behaviour (critical differentiator)

When an alert is received:

1. Validate its payload and resolve the service by ID or slug.
2. Normalize `environment`, `severity`, timestamp and fingerprint.
3. Search for an unresolved incident with the same service, environment and fingerprint.
4. If found, attach/update the alert, increment the occurrence count, update `lastSeenAt` and write an audit event. Do not create a duplicate incident.
5. If not found, search for the latest deployment for the same service and environment where `status = success` and `deployedAt` is between `alert.occurredAt - 15 minutes` and `alert.occurredAt`.
6. Create a new incident. If a deployment matched, attach it as a **possible recent deployment match** with the time delta and reason. If not, leave correlation empty.
7. Write an audit event.

Important: the UI must say “possible match” or “recent deployment match”; time proximity is not proof of causation. Make the time window configurable through `CORRELATION_WINDOW_MINUTES`.

## 8. Professional UI specification

### Visual direction

- Modern B2B SaaS operations console.
- Default dark graphite/navy interface with restrained blue/indigo accent; optionally support light theme only after dark theme is complete.
- Clear typography hierarchy, consistent 8px spacing scale, subtle borders, restrained shadows and readable chart labels.
- Use semantic colours consistently: red = critical/error, amber = warning, green = healthy/success, slate = neutral.
- Avoid excessive gradients, glassmorphism, 3D illustrations, oversized empty hero sections and decorative animations.
- Desktop-first dashboard, fully usable on tablet and mobile.

### Application shell

- Collapsible left sidebar with product mark and navigation: Overview, Services, Deployments, Incidents, Activity, Settings.
- Top bar with breadcrumbs/page title, global search (optional), environment filter, notification indicator and user menu.
- Main content width and spacing consistent across routes.
- Active route clearly highlighted; keyboard-visible focus states.

### Reusable components to build

- `AppShell`, `Sidebar`, `Topbar`, `PageHeader`, `Breadcrumbs`
- `KpiCard`, `TrendIndicator`, `HealthBadge`, `SeverityBadge`, `StatusBadge`
- `DataTable`, `TableToolbar`, `FilterBar`, `DateRangeFilter`, `Pagination`
- `DeploymentTimeline`, `IncidentTimeline`, `ActivityFeed`
- `CorrelationPanel`, `CorrelationBadge`, `EventMetadata`
- `EmptyState`, `ErrorState`, `SkeletonTable`, `LoadingOverlay`
- `ConfirmDialog`, `FormDialog`, `DetailSheet`, `CopyButton`
- `Toast` notifications and form-level validation messages

Use shadcn/ui components (Button, Card, Badge, Table, Tabs, Dialog, Sheet, DropdownMenu, Select, Input, Textarea, Tooltip, AlertDialog, Skeleton) instead of creating inconsistent one-off controls.

### Pages and routes

- `/login` — polished sign-in form.
- `/dashboard` — KPI cards, deployment/incident charts, recent activity.
- `/services` — searchable/filterable service list; create/edit service dialog.
- `/services/:id` — service overview, environments, deployments and incidents.
- `/deployments` — deployment table and timeline; manual deployment dialog; webhook instructions.
- `/incidents` — filterable incident inbox with severity/status/assignee.
- `/incidents/:id` — incident summary, correlation panel, linked alert, event timeline, notes and status actions.
- `/settings` — basic profile and demo webhook secret instructions (never reveal production secrets).

### UX quality requirements

Every page must include loading, empty, error and success states. Disable submit buttons while saving, prevent double submission, show field-level validation, confirm destructive actions, preserve filters during navigation where practical, and provide useful empty-state actions. Do not leave dead buttons or fake links.

## 9. Antigravity operating rules

Use Antigravity's implementation plan and task artifacts before multi-file changes. Review diffs before accepting changes. Use its browser workflow for responsive and end-to-end QA where available. Official guidance: https://antigravity.google/docs/overview/ and https://antigravity.google/docs/ide/extensions/.

For every prompt below:

- Ask Antigravity to inspect the current repository before editing.
- Tell it not to overwrite working code without explaining why.
- Require it to list files changed and commands run.
- Require it to run lint/tests/build and report actual output.
- Review the diff; do not blindly accept generated code.
- Ask it to explain unfamiliar code in plain language before you keep it.

### Prompt 0 — Plan before coding

```text
Act as a senior MERN-stack engineer and product-minded technical lead. I need to build DeployLens, a professional release-reliability and incident-correlation dashboard for a software engineering team.

First inspect the current workspace. Do not write implementation code yet. Produce an implementation plan with milestones, repository structure, data models, API contracts, UI routes/components, security decisions, testing strategy and risks. The stack is React + Vite, Node.js + Express, MongoDB + Mongoose. Use JavaScript ES modules. Use Tailwind + shadcn/ui + lucide-react + Recharts on the frontend, and JWT + bcrypt + Zod validation on the backend.

The five features are: (1) authentication and admin/engineer roles, (2) service catalog, (3) deployment tracking with a protected webhook, (4) alert ingestion with deduplication, possible recent-deployment correlation and incident lifecycle, (5) analytics dashboard.

Keep this a single MERN application, not microservices. The app must be honest that deployment correlation is a possible match, not proven root cause. No real cloud provisioning, Kubernetes, external notification integrations or AI root-cause claims. Include loading/empty/error states and tests. Identify assumptions and ask only questions that genuinely block implementation. Wait for my approval of the plan before coding.
```

### Prompt 1 — Repository foundation and backend skeleton

```text
Implement only the approved repository foundation. Inspect existing files first and preserve working work. Create the client/server structure, package scripts, ESLint/Prettier configuration, .gitignore, root README placeholder and .env.example files with variable names only (no real secrets). Build the Express app/server separation, MongoDB connection module, /api/v1/health route, JSON parsing, CORS, Helmet, rate limiting, request logging and a centralized not-found/error handler. Add a consistent JSON response format. Do not implement business features yet. Verify server startup and frontend startup, run lint and build, and report exact commands/results and files changed.
```

### Prompt 2 — Backend models, auth and service catalog

```text
Implement backend foundations for authentication and the service catalog only. Use Mongoose models, controller/service separation, Express routers, Zod request validation, async error handling and role middleware. Implement register, login and current-user endpoints using bcrypt and JWT. Do not allow a public user to register as admin. Implement service list/create/read/update/deactivate endpoints with pagination, allowlisted filters and ownership/role checks. Never return passwordHash. Add indexes that match real queries. Add API tests for valid/invalid login, duplicate email, unauthorised access, forbidden role and service CRUD. Run tests and explain the data flow. Do not build the frontend in this phase.
```

### Prompt 3 — Deployment and alert/incident backend logic

```text
Implement deployment tracking, alert ingestion and incident correlation in the backend. Add Deployment, Alert, Incident and AuditLog models and indexes. Implement authenticated manual deployment creation/list/detail plus protected webhook endpoints for deployment and alert events. Validate webhook secrets using environment variables; never hardcode secrets. Add idempotency protection for webhook events. Implement duplicate alert grouping by service + environment + fingerprint. For a new alert, correlate only to the latest successful deployment for the same service/environment within CORRELATION_WINDOW_MINUTES before the alert time. Save an explanatory possible-match object, not a root-cause verdict. Implement incident list/detail, status transitions, assignment and notes with audit history. Require a resolution summary before resolving. Add tests for webhook authentication, malformed payloads, duplicate alerts, matching deployment, no-match case, time-window boundary and valid/invalid status transitions. Run all tests and explain the algorithm with one example.
```

### Prompt 4 — Professional React application shell and pages

```text
Build the frontend as a professional B2B SaaS operations console using React + Vite, Tailwind and shadcn/ui. Use a restrained graphite/navy visual system, blue/indigo accent, semantic status colours, lucide icons and responsive layout. Build AppShell, collapsible Sidebar, Topbar, PageHeader, reusable KPI cards, badges, data-table toolbar, filters, pagination, skeletons, empty/error states, confirmation dialog and toast notifications. Create routes for Login, Dashboard, Services, Service Detail, Deployments, Incidents, Incident Detail and Settings. Use React Router, Axios, TanStack Query, React Hook Form and Zod. Use mock fixtures temporarily only when the API is not ready, and isolate them so they can be removed. Do not create decorative buttons with no behaviour. Run lint and build; show screenshots or browser verification if available.
```

### Prompt 5 — API integration and user workflows

```text
Connect every frontend page to the real backend. Add a single Axios client with base URL and auth handling; use TanStack Query keys, loading/error states and invalidation after mutations. Implement login/logout/session restoration, service CRUD, manual deployment creation, incident list/detail, acknowledge/investigate/resolve actions, assignment and notes. Implement a clearly labelled demo-event panel that sends test deployment and alert requests to our real webhook/API endpoints; it must not pretend to connect to a real cloud provider. Make sure the dashboard numbers and charts come from API aggregation endpoints, not hardcoded values. Test the complete flow: login → create service → add successful deployment → send matching alert → see possible deployment match → acknowledge → investigate → resolve with summary. Fix all console errors and broken interactions.
```

### Prompt 6 — Testing, security and polish

```text
Perform a production-minded quality pass. Inspect the complete repository and identify security, validation, accessibility, responsiveness and error-handling gaps. Add/complete tests for API validation, RBAC, webhook secret checks, duplicate events, correlation logic and incident transitions. Verify password hashes are never exposed, secrets are not committed, CORS is configured, rate limiting is active, list queries are paginated and errors do not leak stack traces in production. Use browser testing to check desktop, tablet and mobile layouts and execute the full user workflow. Fix issues rather than only listing them. Run lint, all tests and production builds for client and server. Return a concise test report with actual pass/fail counts and known limitations.
```

### Prompt 7 — Final documentation and release readiness

```text
Prepare the project for a public GitHub submission. Update README.md with the actual implemented features, architecture, stack, prerequisites, setup steps, environment variables, seed/demo instructions, frontend/backend commands, API examples, webhook payload examples, test commands, screenshots/demo links, deployment instructions, security notes, known limitations and Code0 development activity section. Do not claim any feature, test, deployment or Code0 activity unless it exists and I have verified it. Add docs/API.md and docs/DATA_MODEL.md if useful. Check all links and commands. Ensure .env files and credentials are excluded from Git. Run final lint, tests and production builds and report exact output. Do not create fake screenshots; tell me where to capture real screenshots.
```

## 10. Development schedule (target: 48–54 focused hours)

| Phase | Work | Target time | Exit condition |
|---|---|---:|---|
| 0 | Requirements, repo, implementation plan | 2 h | Approved plan and clean repo |
| 1 | Backend foundation, DB, auth, services | 8 h | Auth and service APIs pass tests |
| 2 | Deployment, alert, correlation, incidents | 10 h | Core event-to-incident flow works |
| 3 | Frontend shell and pages | 10 h | All routes render responsively |
| 4 | API integration and dashboard | 8 h | End-to-end workflow works |
| 5 | Testing, debugging, security, polish | 7 h | Tests/builds pass; no dead controls |
| 6 | README, screenshots, demo, GitHub | 5 h | Public repo is reproducible |

Do not spend more than 2 hours on visual polish before the end-to-end workflow works.

## 11. Definition of done

- [ ] A new user can register and sign in.
- [ ] Role restrictions are enforced on the server, not just hidden in the UI.
- [ ] An admin can create and edit a service.
- [ ] An engineer can view a service and its deployment/incident history.
- [ ] A deployment can be created in the UI and ingested by the webhook.
- [ ] An alert can be created in the UI and ingested by the webhook.
- [ ] Repeated alerts with the same fingerprint are deduplicated/grouped.
- [ ] A recent successful deployment is shown as a possible match only when service, environment and time window match.
- [ ] An incident can be acknowledged, investigated, assigned and resolved with a resolution summary.
- [ ] Audit history shows important actions.
- [ ] Dashboard metrics are derived from database records.
- [ ] All main screens have loading, empty, error and success states.
- [ ] API tests cover auth, RBAC, webhooks, deduplication, correlation and incident transitions.
- [ ] Frontend and backend lint/test/build commands pass.
- [ ] README setup works on a fresh clone.
- [ ] `.env`, database credentials, JWT secrets and webhook secrets are not committed.
- [ ] Code0 extension usage is documented truthfully in 3–5 activities with evidence.

## 12. Submission warning: Antigravity and Code0

The hiring email specifically requires the **Code0 VS Code extension** and 3–5 documented development activities. Antigravity is a separate development environment and does not automatically satisfy that requirement. Use Antigravity for the main implementation if preferred, but also use the required Code0 extension in its supported VS Code setup for genuine tasks. Record the exact prompt/task, what Code0 suggested, what you independently checked, the final change and evidence (screenshots or commit references). Never invent Code0 usage.

Code0 marketplace: https://marketplace.visualstudio.com/items?itemName=frigga.code0
