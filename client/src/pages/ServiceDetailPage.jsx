import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ExternalLink, Power } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/features/auth/AuthContext';
import { CRITICALITIES } from '@/lib/constants';
import { formatDateTime, formatRelativeTime, getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { NativeSelect } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  CorrelationBadge,
  CriticalityBadge,
  DeploymentStatusBadge,
  EnvironmentBadge,
  IncidentStatusBadge,
  SeverityBadge,
} from '@/components/common/StatusBadges';
import { EmptyState, ErrorState, SkeletonTable } from '@/components/common/PageFeedback';

export function ServiceDetailPage() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [updatingCrit, setUpdatingCrit] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['services', id],
    queryFn: async () => {
      const { data: res } = await api.get(`/services/${id}`);
      return res.data;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload) => {
      const { data: res } = await api.patch(`/services/${id}`, payload);
      return res.data.service;
    },
    onSuccess: () => {
      toast.success('Service updated');
      queryClient.invalidateQueries({ queryKey: ['services'] });
      setUpdatingCrit(false);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
      setUpdatingCrit(false);
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: async () => {
      const { data: res } = await api.delete(`/services/${id}`);
      return res.data.service;
    },
    onSuccess: () => {
      toast.success('Service deactivated');
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  if (isLoading) return <SkeletonTable rows={6} columns={4} />;
  if (isError) return <ErrorState message={getErrorMessage(error)} onRetry={refetch} />;

  const { service, recentDeployments, recentIncidents } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <Link
            to="/services"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Services
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-semibold tracking-tight">{service.name}</h1>
            <CriticalityBadge criticality={service.criticality} />
            <Badge variant={service.isActive ? 'success' : 'outline'}>
              {service.isActive ? 'Active' : 'Inactive'}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">{service.description || 'No description provided.'}</p>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2 flex-wrap">
            <NativeSelect
              aria-label="Update criticality"
              className="w-[140px]"
              disabled={updatingCrit}
              value={service.criticality}
              onChange={(e) => {
                setUpdatingCrit(true);
                updateMutation.mutate({ criticality: e.target.value });
              }}
            >
              {CRITICALITIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
            {service.isActive && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" className="text-red-400 hover:text-red-300">
                    <Power className="h-3.5 w-3.5" /> Deactivate
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Deactivate {service.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This marks the service inactive while preserving all historical deployments and incidents.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => deactivateMutation.mutate()}>
                      Deactivate
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="p-4 space-y-2 text-xs">
            <div className="text-muted-foreground">Slug</div>
            <div className="font-mono text-sm text-foreground">{service.slug}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-2 text-xs">
            <div className="text-muted-foreground">Owner Team</div>
            <div className="text-sm font-medium text-foreground">{service.ownerTeam || '—'}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-2 text-xs">
            <div className="text-muted-foreground">Environments</div>
            <div className="flex flex-wrap gap-1.5">
              {service.environments.map((env) => (
                <EnvironmentBadge key={env} environment={env} />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {service.repositoryUrl && (
        <a
          href={service.repositoryUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          {service.repositoryUrl}
        </a>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Deployments</CardTitle>
            <CardDescription>Latest 10 releases for {service.name}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {recentDeployments.length === 0 ? (
              <div className="p-6">
                <EmptyState title="No deployments yet" description="Record a deployment for this service." />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Version</TableHead>
                    <TableHead>Environment</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Deployed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentDeployments.map((dep) => (
                    <TableRow key={dep._id}>
                      <TableCell>
                        <div className="font-mono text-xs text-blue-300">{dep.version}</div>
                        <div className="text-[11px] text-muted-foreground">{dep.actor}</div>
                      </TableCell>
                      <TableCell>
                        <EnvironmentBadge environment={dep.environment} />
                      </TableCell>
                      <TableCell>
                        <DeploymentStatusBadge status={dep.status} />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground" title={formatDateTime(dep.deployedAt)}>
                        {formatRelativeTime(dep.deployedAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Incidents</CardTitle>
            <CardDescription>{service.openIncidents} currently open</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {recentIncidents.length === 0 ? (
              <div className="p-6">
                <EmptyState title="No incidents recorded" description="No alerts have triggered incidents for this service." />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Incident</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Match</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentIncidents.map((inc) => (
                    <TableRow key={inc._id}>
                      <TableCell>
                        <Link to={`/incidents/${inc._id}`} className="font-medium text-foreground hover:text-primary">
                          {inc.title}
                        </Link>
                        <div className="text-[11px] font-mono text-muted-foreground">{inc.incidentKey}</div>
                      </TableCell>
                      <TableCell>
                        <SeverityBadge severity={inc.severity} />
                      </TableCell>
                      <TableCell>
                        <IncidentStatusBadge status={inc.status} />
                      </TableCell>
                      <TableCell>
                        <CorrelationBadge correlation={inc.correlation} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

