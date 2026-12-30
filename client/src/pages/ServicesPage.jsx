import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Boxes, Plus, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/features/auth/AuthContext';
import { CRITICALITIES, ENVIRONMENTS } from '@/lib/constants';
import { formatRelativeTime, getErrorMessage } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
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
import { CriticalityBadge, DeploymentStatusBadge, EnvironmentBadge } from '@/components/common/StatusBadges';
import { EmptyState, ErrorState, PageHeader, Pagination, SkeletonTable } from '@/components/common/PageFeedback';

const serviceSchema = z.object({
  name: z.string().trim().min(2, 'Service name is required'),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, numbers, and hyphens only'),
  description: z.string().trim().max(500).optional().default(''),
  ownerTeam: z.string().trim().max(100).optional().default('Platform Engineering'),
  repositoryUrl: z.string().trim().optional().default(''),
  criticality: z.enum(['low', 'medium', 'high', 'critical']),
  environments: z.array(z.enum(['development', 'staging', 'production'])).min(1, 'Select at least one environment'),
});

function CreateServiceDialog({ open, onOpenChange }) {
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(serviceSchema),
    defaultValues: {
      name: '',
      slug: '',
      description: '',
      ownerTeam: 'Platform Engineering',
      repositoryUrl: '',
      criticality: 'medium',
      environments: ['staging', 'production'],
    },
  });

  const selectedEnvs = watch('environments') || [];

  const createMutation = useMutation({
    mutationFn: async (payload) => {
      const { data } = await api.post('/services', payload);
      return data.data.service;
    },
    onSuccess: (service) => {
      toast.success(`Service "${service.name}" created`);
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      reset();
      onOpenChange(false);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err, 'Failed to create service'));
    },
  });

  const toggleEnv = (envValue) => {
    const exists = selectedEnvs.includes(envValue);
    const next = exists
      ? selectedEnvs.filter((item) => item !== envValue)
      : [...selectedEnvs, envValue];
    setValue('environments', next, { shouldValidate: true });
  };

  const handleNameChange = (e) => {
    const value = e.target.value;
    setValue('name', value);
    const derived = value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    setValue('slug', derived, { shouldValidate: true });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Register Service</DialogTitle>
          <DialogDescription>
            Add a service to track its deployments, alerts, and incident correlation.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit((vals) => createMutation.mutateAsync(vals))} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="svc-name">Service name</Label>
              <Input id="svc-name" placeholder="Payment API" {...register('name')} onChange={handleNameChange} />
              {errors.name && <p className="text-xs text-red-400">{errors.name.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="svc-slug">Slug</Label>
              <Input id="svc-slug" placeholder="payment-api" {...register('slug')} />
              {errors.slug && <p className="text-xs text-red-400">{errors.slug.message}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="svc-desc">Description</Label>
            <Textarea id="svc-desc" placeholder="Core service responsibilities..." {...register('description')} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="svc-team">Owner team</Label>
              <Input id="svc-team" placeholder="Payments" {...register('ownerTeam')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="svc-crit">Criticality</Label>
              <NativeSelect id="svc-crit" {...register('criticality')}>
                {CRITICALITIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="svc-repo">Repository URL (optional)</Label>
            <Input id="svc-repo" placeholder="https://github.com/org/repo" {...register('repositoryUrl')} />
          </div>

          <div className="space-y-1.5">
            <Label>Environments</Label>
            <div className="flex flex-wrap gap-2">
              {ENVIRONMENTS.map((env) => {
                const active = selectedEnvs.includes(env.value);
                return (
                  <button
                    key={env.value}
                    type="button"
                    onClick={() => toggleEnv(env.value)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-primary bg-primary/15 text-blue-300'
                        : 'border-border bg-background/50 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {env.label}
                  </button>
                );
              })}
            </div>
            {errors.environments && <p className="text-xs text-red-400">{errors.environments.message}</p>}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create service'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ServicesPage() {
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState('');
  const [criticality, setCriticality] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['services', search, criticality, statusFilter, page],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search.trim()) params.set('search', search.trim());
      if (criticality) params.set('criticality', criticality);
      if (statusFilter) params.set('isActive', statusFilter);
      const { data: res } = await api.get(`/services?${params.toString()}`);
      return res;
    },
  });

  const services = data?.data?.services || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Service Catalog"
        description="Inventory of monitored application services, environments, and current incident status."
        actions={
          isAdmin ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New service
            </Button>
          ) : (
            <Badge variant="outline">Admin role required to create services</Badge>
          )
        }
      />

      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, slug, or team..."
              className="pl-9"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <NativeSelect
            className="sm:w-[160px]"
            aria-label="Filter by criticality"
            value={criticality}
            onChange={(e) => {
              setCriticality(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All criticalities</option>
            {CRITICALITIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            className="sm:w-[140px]"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </NativeSelect>
        </CardContent>
      </Card>

      {isLoading ? (
        <SkeletonTable rows={5} columns={6} />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : services.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No services found"
          description="Try clearing filters or register a new application service."
          action={
            isAdmin ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Register first service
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
                  <TableHead>Service</TableHead>
                  <TableHead>Team</TableHead>
                  <TableHead>Criticality</TableHead>
                  <TableHead>Environments</TableHead>
                  <TableHead>Last Deployment</TableHead>
                  <TableHead>Open Incidents</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {services.map((svc) => (
                  <TableRow key={svc._id}>
                    <TableCell>
                      <Link
                        to={`/services/${svc._id}`}
                        className="font-medium text-foreground hover:text-primary flex items-center gap-2"
                      >
                        {svc.name}
                        {!svc.isActive && <Badge variant="outline">Inactive</Badge>}
                      </Link>
                      <div className="font-mono text-[11px] text-muted-foreground mt-0.5">{svc.slug}</div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{svc.ownerTeam || '—'}</TableCell>
                    <TableCell>
                      <CriticalityBadge criticality={svc.criticality} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {svc.environments.map((env) => (
                          <EnvironmentBadge key={env} environment={env} />
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      {svc.lastDeployment ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-blue-300">
                              {svc.lastDeployment.version}
                            </span>
                            <DeploymentStatusBadge status={svc.lastDeployment.status} />
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatRelativeTime(svc.lastDeployment.deployedAt)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">None recorded</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {svc.openIncidents > 0 ? (
                        <Badge variant="critical">{svc.openIncidents} open</Badge>
                      ) : (
                        <Badge variant="success">Healthy</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <Pagination meta={data?.meta} onPageChange={setPage} />
        </>
      )}

      {isAdmin && <CreateServiceDialog open={createOpen} onOpenChange={setCreateOpen} />}
    </div>
  );
}

