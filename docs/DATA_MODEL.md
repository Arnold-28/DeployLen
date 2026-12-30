# DeployLens Data Model

All collections are stored in MongoDB using Mongoose schemas in `server/src/models/`.

## Collections

### User (`User.js`)
- `name` (String, required)
- `email` (String, unique, lowercase, required)
- `passwordHash` (String, `select: false`, stripped in `toJSON`)
- `role` (`'admin' | 'engineer'`, default `'engineer'`)
- Timestamps: `createdAt`, `updatedAt`

### Service (`Service.js`)
- `name` (String, required)
- `slug` (String, unique, lowercase kebab-case)
- `description` (String)
- `owner` (ObjectId ref `User`, nullable)
- `ownerTeam` (String)
- `repositoryUrl` (String, optional http/https URL)
- `criticality` (`'low' | 'medium' | 'high' | 'critical'`)
- `environments` (Array of `'development' | 'staging' | 'production'`)
- `isActive` (Boolean, default `true`)
- Indexes: `{ isActive: 1, criticality: 1 }`, text index on `name`, `slug`, `description`

### Deployment (`Deployment.js`)
- `service` (ObjectId ref `Service`, required)
- `environment`, `version`, `commitSha`, `branch`, `actor`
- `status` (`'started' | 'success' | 'failed' | 'rolled_back'`)
- `deployedAt`, `completedAt` (Date)
- `releaseUrl`, `notes`
- `source` (`'manual' | 'webhook'`)
- `externalId` (unique partial index when string — enables webhook idempotency)
- Indexes: `{ service: 1, environment: 1, deployedAt: -1 }`, `{ status: 1, deployedAt: -1 }`

### Alert (`Alert.js`)
- `service` (ObjectId ref `Service`), `environment`, `source`
- `externalAlertId` (unique partial index when string — enables webhook idempotency)
- `title`, `message`, `severity` (`'info' | 'warning' | 'critical'`)
- `fingerprint` (normalized key for deduplication)
- `occurredAt`, `lastSeenAt`, `occurrenceCount`
- `incident` (ObjectId ref `Incident`)
- Indexes: `{ service: 1, environment: 1, fingerprint: 1 }`, `{ occurredAt: -1 }`

### Incident (`Incident.js`)
- `incidentKey` (unique sequential ID like `INC-000001` via `Counter` collection)
- `title`, `summary`, `service`, `environment`, `fingerprint`
- `severity` (`'info' | 'warning' | 'critical'`)
- `status` (`'open' | 'acknowledged' | 'investigating' | 'resolved'`)
- `assignee` (ObjectId ref `User`, nullable)
- `alerts` (Array of ObjectId refs `Alert`), `alertCount`
- `correlation`: `{ deployment, matchedAt, deltaMinutes, windowMinutes, reason, confidenceLabel }`
- `openedAt`, `acknowledgedAt`, `resolvedAt`, `resolutionSummary`
- Indexes: `{ status: 1, severity: 1, openedAt: -1 }`, `{ service: 1, environment: 1, fingerprint: 1, status: 1 }`, `{ openedAt: -1 }`

### AuditLog (`AuditLog.js`)
- `actor` (ObjectId ref `User`, nullable), `actorLabel`
- `entityType` (`'user' | 'service' | 'deployment' | 'alert' | 'incident'`)
- `entityId` (ObjectId)
- `action` (String, e.g. `incident.opened`, `alert.deduplicated`, `incident.status_changed`)
- `message`, `metadata`, `createdAt`
- Indexes: `{ entityType: 1, entityId: 1, createdAt: -1 }`, `{ createdAt: -1 }`

