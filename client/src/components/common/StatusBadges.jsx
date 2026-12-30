import { Badge } from '@/components/ui/badge';
import { GitCommitHorizontal } from 'lucide-react';

const SEVERITY_MAP = {
  critical: { variant: 'critical', dot: 'bg-red-400', label: 'Critical' },
  warning: { variant: 'warning', dot: 'bg-amber-400', label: 'Warning' },
  info: { variant: 'info', dot: 'bg-sky-400', label: 'Info' },
};

const CRITICALITY_MAP = {
  critical: { variant: 'critical', label: 'Critical' },
  high: { variant: 'warning', label: 'High' },
  medium: { variant: 'info', label: 'Medium' },
  low: { variant: 'outline', label: 'Low' },
};

const INCIDENT_STATUS_MAP = {
  open: { variant: 'critical', label: 'Open' },
  acknowledged: { variant: 'warning', label: 'Acknowledged' },
  investigating: { variant: 'default', label: 'Investigating' },
  resolved: { variant: 'success', label: 'Resolved' },
};

const DEPLOY_STATUS_MAP = {
  success: { variant: 'success', label: 'Success' },
  failed: { variant: 'critical', label: 'Failed' },
  rolled_back: { variant: 'warning', label: 'Rolled back' },
  started: { variant: 'info', label: 'Started' },
};

export function SeverityBadge({ severity }) {
  const cfg = SEVERITY_MAP[severity] || { variant: 'secondary', dot: 'bg-slate-400', label: severity };
  return (
    <Badge variant={cfg.variant}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </Badge>
  );
}

export function CriticalityBadge({ criticality }) {
  const cfg = CRITICALITY_MAP[criticality] || { variant: 'secondary', label: criticality };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function IncidentStatusBadge({ status }) {
  const cfg = INCIDENT_STATUS_MAP[status] || { variant: 'secondary', label: status };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function DeploymentStatusBadge({ status }) {
  const cfg = DEPLOY_STATUS_MAP[status] || { variant: 'secondary', label: status };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function EnvironmentBadge({ environment }) {
  const styles =
    environment === 'production'
      ? 'border-blue-500/30 bg-blue-500/10 text-blue-300'
      : environment === 'staging'
        ? 'border-violet-500/30 bg-violet-500/10 text-violet-300'
        : 'border-slate-500/30 bg-slate-500/10 text-slate-300';
  return <Badge className={styles}>{environment}</Badge>;
}

export function CorrelationBadge({ correlation }) {
  if (!correlation?.deployment) {
    return <span className="text-xs text-muted-foreground">No recent match</span>;
  }
  return (
    <Badge variant="warning" title={correlation.reason}>
      <GitCommitHorizontal className="h-3 w-3" />
      Possible match ({correlation.deltaMinutes}m)
    </Badge>
  );
}

