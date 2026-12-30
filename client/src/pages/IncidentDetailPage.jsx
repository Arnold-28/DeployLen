import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowLeft,
  CheckCircle2,
  GitCommitHorizontal,
  Info,
  MessageSquarePlus,
  UserCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import { NEXT_INCIDENT_STATUSES } from '@/lib/constants';
import { formatDateTime, formatRelativeTime, getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label, NativeSelect, Textarea } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  EnvironmentBadge,
  IncidentStatusBadge,
  SeverityBadge,
} from '@/components/common/StatusBadges';
import { ErrorState, SkeletonTable } from '@/components/common/PageFeedback';

export function IncidentDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [noteText, setNoteText] = useState('');
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolutionSummary, setResolutionSummary] = useState('');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['incidents', id],
    queryFn: async () => {
      const { data: res } = await api.get(`/incidents/${id}`);
      return res.data;
    },
  });

  const { data: usersData } = useQuery({
    queryKey: ['auth', 'users'],
    queryFn: async () => {
      const { data: res } = await api.get('/auth/users');
      return res.data.users;
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['incidents', id] });
    queryClient.invalidateQueries({ queryKey: ['incidents'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['activity'] });
  };

  const statusMutation = useMutation({
    mutationFn: async (payload) => {
      const { data: res } = await api.patch(`/incidents/${id}/status`, payload);
      return res.data.incident;
    },
    onSuccess: (inc) => {
      toast.success(`Incident marked ${inc.status}`);
      setResolveOpen(false);
      setResolutionSummary('');
      invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const assignMutation = useMutation({
    mutationFn: async (assigneeId) => {
      const { data: res } = await api.patch(`/incidents/${id}/assignee`, {
        assigneeId: assigneeId || null,
      });
      return res.data.incident;
    },
    onSuccess: () => {
      toast.success('Assignee updated');
      invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  const noteMutation = useMutation({
    mutationFn: async (message) => {
      const { data: res } = await api.post(`/incidents/${id}/notes`, { message });
      return res.data.note;
    },
    onSuccess: () => {
      toast.success('Note added');
      setNoteText('');
      invalidate();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (isLoading) return <SkeletonTable rows={6} columns={3} />;
  if (isError) return <ErrorState message={getErrorMessage(error)} onRetry={refetch} />;

  const { incident, timeline } = data;
  const nextStates = NEXT_INCIDENT_STATUSES[incident.status] || [];
  const corr = incident.correlation;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2 min-w-0">
          <Link
            to="/incidents"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Incidents
          </Link>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs text-muted-foreground">{incident.incidentKey}</span>
            <SeverityBadge severity={incident.severity} />
            <IncidentStatusBadge status={incident.status} />
            <EnvironmentBadge environment={incident.environment} />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">{incident.title}</h1>
          <p className="text-sm text-muted-foreground max-w-3xl">{incident.summary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {nextStates.includes('acknowledged') && (
            <Button
              variant="outline"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate({ status: 'acknowledged' })}
            >
              Acknowledge
            </Button>
          )}
          {nextStates.includes('investigating') && (
            <Button
              variant="secondary"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate({ status: 'investigating' })}
            >
              Start investigating
            </Button>
          )}
          {nextStates.includes('resolved') && (
            <Button
              disabled={statusMutation.isPending}
              onClick={() => setResolveOpen(true)}
            >
              <CheckCircle2 className="h-4 w-4" />
              Resolve
            </Button>
          )}
        </div>
      </div>

      {/* Possible Recent Deployment Match panel */}
      <Card
        className={
          corr?.deployment
            ? 'border-amber-500/35 bg-amber-500/5'
            : 'border-border bg-card'
        }
      >
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              {corr?.deployment ? (
                <>
                  <GitCommitHorizontal className="h-4 w-4 text-amber-400" />
                  <span>Possible Recent Deployment Match</span>
                  <Badge variant="warning">Time proximity: {corr.deltaMinutes} min</Badge>
                </>
              ) : (
                <>
                  <Info className="h-4 w-4 text-muted-foreground" />
                  <span>No Recent Deployment Match</span>
                </>
              )}
            </CardTitle>
            <Badge variant="outline" className="text-[10px]">
              Heuristic lead — not proven root cause
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="text-sm space-y-3">
          {corr?.deployment ? (
            <>
              <p className="text-xs text-muted-foreground leading-relaxed">{corr.reason}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-md border border-border bg-background/60 p-3 text-xs">
                <div>
                  <div className="text-muted-foreground">Version</div>
                  <div className="font-mono text-blue-300 font-medium mt-0.5">
                    {corr.deployment.version}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Commit / Branch</div>
                  <div className="font-mono mt-0.5">
                    {corr.deployment.commitSha ? corr.deployment.commitSha.slice(0, 7) : '—'} ·{' '}
                    {corr.deployment.branch || 'main'}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">Actor</div>
                  <div className="mt-0.5">{corr.deployment.actor}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Deployed At</div>
                  <div className="mt-0.5">{formatDateTime(corr.deployment.deployedAt)}</div>
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              No successful deployment was recorded for {incident.service?.name} in{' '}
              {incident.environment} within the configured correlation window prior to this alert.
            </p>
          )}
        </CardContent>
      </Card>

      {incident.status === 'resolved' && incident.resolutionSummary && (
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-emerald-400 flex items-center gap-2 text-sm">
              <CheckCircle2 className="h-4 w-4" />
              Resolution Summary
            </CardTitle>
            <CardDescription>Resolved {formatDateTime(incident.resolvedAt)}</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-foreground/90">
            {incident.resolutionSummary}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Main timeline & notes */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Investigation Notes & Audit Timeline</CardTitle>
              <CardDescription>All alert groupings, status changes, assignments, and engineer notes</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (noteText.trim().length < 2) return;
                  noteMutation.mutate(noteText.trim());
                }}
                className="space-y-2"
              >
                <Label htmlFor="note-input">Add investigation note</Label>
                <Textarea
                  id="note-input"
                  placeholder="Document observations, checks run, or rollback steps..."
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={noteMutation.isPending || noteText.trim().length < 2}
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    {noteMutation.isPending ? 'Posting...' : 'Add note'}
                  </Button>
                </div>
              </form>

              <div className="border-t border-border pt-4 space-y-3">
                {timeline.map((item) => (
                  <div key={item._id} className="rounded-md border border-border/70 bg-background/40 p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {item.action}
                        </Badge>
                        <span className="text-xs font-medium text-foreground">
                          {item.actor?.name || item.actorLabel || 'System'}
                        </span>
                      </div>
                      <span className="text-[11px] text-muted-foreground" title={formatDateTime(item.createdAt)}>
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-foreground/90 leading-relaxed">{item.message}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Metadata sidebar */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-primary" />
                Assignment & Metadata
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="assignee-select">Assignee</Label>
                <NativeSelect
                  id="assignee-select"
                  value={incident.assignee?._id || ''}
                  disabled={assignMutation.isPending}
                  onChange={(e) => assignMutation.mutate(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {(usersData || []).map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex justify-between border-t border-border/60 pt-3">
                <span className="text-muted-foreground">Service</span>
                <Link to={`/services/${incident.service?._id}`} className="text-primary hover:underline font-medium">
                  {incident.service?.name}
                </Link>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Grouped Alerts</span>
                <span className="font-mono">{incident.alertCount}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground shrink-0">Fingerprint</span>
                <span className="font-mono text-[11px] truncate" title={incident.fingerprint}>
                  {incident.fingerprint}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Opened</span>
                <span>{formatDateTime(incident.openedAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Acknowledged</span>
                <span>{formatDateTime(incident.acknowledgedAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Resolved</span>
                <span>{formatDateTime(incident.resolvedAt)}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Linked Alerts ({incident.alerts?.length || 0})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {(incident.alerts || []).map((alert) => (
                <div key={alert._id} className="rounded-md border border-border/70 bg-background/40 p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{alert.title}</span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      x{alert.occurrenceCount}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Source: {alert.source} · Last seen {formatRelativeTime(alert.lastSeenAt)}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Resolve dialog requiring summary */}
      <Dialog open={resolveOpen} onOpenChange={setResolveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Resolve {incident.incidentKey}</DialogTitle>
            <DialogDescription>
              A resolution summary is required before closing this incident.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="res-summary">Resolution summary</Label>
            <Textarea
              id="res-summary"
              placeholder="Explain what stabilized the service and any follow-up actions..."
              value={resolutionSummary}
              onChange={(e) => setResolutionSummary(e.target.value)}
            />
            {resolutionSummary.length > 0 && resolutionSummary.trim().length < 5 && (
              <p className="text-xs text-red-400">Enter at least 5 characters.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={statusMutation.isPending || resolutionSummary.trim().length < 5}
              onClick={() =>
                statusMutation.mutate({
                  status: 'resolved',
                  resolutionSummary: resolutionSummary.trim(),
                })
              }
            >
              {statusMutation.isPending ? 'Resolving...' : 'Confirm resolution'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

