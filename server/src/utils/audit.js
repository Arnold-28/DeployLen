import { AuditLog } from '../models/AuditLog.js';

export async function writeAudit({
  actor = null,
  actorLabel = 'System',
  entityType,
  entityId,
  action,
  message,
  metadata = {},
}) {
  return AuditLog.create({
    actor: actor?._id || actor || null,
    actorLabel: actor?.name || actorLabel,
    entityType,
    entityId,
    action,
    message,
    metadata,
  });
}

