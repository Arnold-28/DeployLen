import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { GitCommitHorizontal, Plus, Rocket, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/features/auth/AuthContext';
import { DEPLOYMENT_STATUSES, ENVIRONMENTS } from '@/lib/constants';
import { formatDateTime, formatRelativeTime, getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DeploymentStatusBadge, EnvironmentBadge } from '@/components/common/StatusBadges';
import { EmptyState, ErrorState, PageHeader, Pagination, SkeletonTable } from '@/components/common/PageFeedback';

const deploymentSchema = z.object({
  serviceId: z.string().min(1, 'Select a service'),
  environment: z.enum(['development', 'staging', 'production']),
  version: z.string().trim().min(1, 'Version is required'),
  commitSha: z.string().trim().max(64).optional().default(''),
  branch: z.string().trim().max(120).optional().default('main'),
  actor: z.string().trim().min(1, 'Actor is required'),
  status: z.enum(['started', 'success', 'failed', 'rolled_back']),
  notes: z.string().trim().max(500).optional().default(''),
});

function RecordDeploymentDialog({ open, onOpenChange, services }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(deploymentSchema),
    defaultValues: {
      serviceId: services[0]?._id || '',
      environment: 'production',
      version: '',
      commitSha: '',
      branch: 'main',
      actor: user?.name || '',
      status: 'success',
      notes: '',
    },
  });

  const mutation = useMutation({
    mutationFn: async (values) => {
      const { data } = await api.post('/deployments', {
        ...values,
        deployedAt: new Date().toISOString(),
      });
      return data.data.deployment;
    },
    onSuccess: (dep) => {
      toast.success(`Deployment ${dep.version} recorded`);
      queryClient.invalidateQueries({ queryKey: ['deployments'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      reset();
      onOpenChange(false);
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record Deployment</DialogTitle>
          <DialogDescription>
            Log a manual or simulated deployment event. It will be eligible for alert correlation.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit((vals) => mutation.mutateAsync(vals))} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="dep-service">Service</Label>
              <NativeSelect id="dep-service" {...register('serviceId')}>
                <option value="">Select service...</option>
                {services.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
              {errors.serviceId && <p className="text-xs text-red-400">{errors.serviceId.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dep-env">Environment</Label>
              <NativeSelect id="dep-env" {...register('environment')}>
                {ENVIRONMENTS.map((e) => (
                  <option key={e.value} value={e.value}>
                    {e.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="dep-version">Version</Label>
              <Input id="dep-version" placeholder="v2.15.0" {...register('version')} />
              {errors.version && <p className="text-xs text-red-400">{errors.version.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dep-status">Status</Label>
              <NativeSelect id="dep-status" {...register('status')}>
                {DEPLOYMENT_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="dep-sha">Commit SHA</Label>
              <Input id="dep-sha" placeholder="a1b2c3d" {...register('commitSha')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dep-branch">Branch</Label>
              <Input id="dep-branch" placeholder="main" {...register('branch')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dep-actor">Actor</Label>
              <Input id="dep-actor" {...register('actor')} />
              {errors.actor && <p className="text-xs text-red-400">{errors.actor.message}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="dep-notes">Release notes (optional)</Label>
            <Textarea id="dep-notes" placeholder="What changed in this release?" {...register('notes')} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || mutation.isPending}>
              {mutation.isPending ? 'Recording...' : 'Record deployment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeploymentsPage() {
  const [search, setSearch] = useState('');
  const [service, setService] = useState('');
  const [environment, setEnvironment] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);

  const { data: servicesData } = useQuery({
    queryKey: ['services', 'selector'],
    queryFn: async () => {
      const { data } = await api.get('/services?limit=100');
      return data.data.services;
    },
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['deployments', search, service, environment, status, page],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (service) params.set('service', service);
      if (environment) params.set('environment', environment);
      if (status) params.set('status', status);
      const { data: res } = await api.get(`/deployments?${params.toString()}`);
      return res;
    },
  });

  const deployments = data?.data?.deployments || [];
  const services = servicesData || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deployments"
        description="Track manual and webhook-ingested release events across services and environments."
        actions={
          <Button onClick={() => setOpen(true)} disabled={services.length === 0}>
            <Plus className="h-4 w-4" />
            Record deployment
          </Button>
        }
      />

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search version, commit SHA, branch, or actor..."
              className="pl-9"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <NativeSelect
            className="md:w-[170px]"
            aria-label="Filter by service"
            value={service}
            onChange={(e) => {
              setService(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All services</option>
            {services.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            className="md:w-[145px]"
            aria-label="Filter by environment"
            value={environment}
            onChange={(e) => {
              setEnvironment(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All environments</option>
            {ENVIRONMENTS.map((e) => (
              <option key={e.value} value={e.value}>
                {e.label}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            className="md:w-[145px]"
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {DEPLOYMENT_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </NativeSelect>
        </CardContent>
      </Card>

      {isLoading ? (
        <SkeletonTable rows={6} columns={6} />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : deployments.length === 0 ? (
        <EmptyState
          icon={Rocket}
          title="No deployments match"
          description="Record a deployment manually or POST to /api/v1/webhooks/deployments."
          action={
            services.length > 0 ? (
              <Button onClick={() => setOpen(true)}>
                <Plus className="h-4 w-4" />
                Record deployment
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Service / Version</TableHead>
                  <TableHead>Environment</TableHead>
                  <TableHead>Commit / Branch</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Deployed At</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deployments.map((dep) => (
                  <TableRow key={dep._id}>
                    <TableCell>
                      <div className="font-medium text-foreground">{dep.service?.name || 'Service'}</div>
                      <div className="font-mono text-xs text-blue-300 mt-0.5">{dep.version}</div>
                    </TableCell>
                    <TableCell>
                      <EnvironmentBadge environment={dep.environment} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      <div className="flex items-center gap-1.5 font-mono">
                        <GitCommitHorizontal className="h-3.5 w-3.5" />
                        {dep.commitSha ? dep.commitSha.slice(0, 7) : '—'}
                      </div>
                      <div className="text-[11px]">{dep.branch || 'main'}</div>
                    </TableCell>
                    <TableCell className="text-xs">{dep.actor}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize text-[10px]">
                        {dep.source}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <DeploymentStatusBadge status={dep.status} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      <div>{formatRelativeTime(dep.deployedAt)}</div>
                      <div className="font-mono text-[10px]">{formatDateTime(dep.deployedAt)}</div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <Pagination meta={data?.meta} onPageChange={setPage} />
        </>
      )}

      <RecordDeploymentDialog open={open} onOpenChange={setOpen} services={services} />
    </div>
  );
}

