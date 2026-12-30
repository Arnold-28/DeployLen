import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { AlertOctagon, BellPlus, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { ENVIRONMENTS, INCIDENT_STATUSES, SEVERITIES } from '@/lib/constants';
import { formatRelativeTime, getErrorMessage } from '@/lib/utils';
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
import {
  CorrelationBadge,
  EnvironmentBadge,
  IncidentStatusBadge,
  SeverityBadge,
} from '@/components/common/StatusBadges';
import { EmptyState, ErrorState, PageHeader, Pagination, SkeletonTable } from '@/components/common/PageFeedback';

const alertSchema = z.object({
  serviceId: z.string().min(1, 'Select a service'),
  environment: z.enum(['development', 'staging', 'production']),
  title: z.string().trim().min(3, 'Alert title is required'),
  message: z.string().trim().max(2000).optional().default(''),
  severity: z.enum(['info', 'warning', 'critical']),
  fingerprint: z.string().trim().optional().default(''),
});

function SimulateAlertDialog({ open, onOpenChange, services }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(alertSchema),
    defaultValues: {
      serviceId: services[0]?._id || '',
      environment: 'production',
      title: '',
      message: '',
      severity: 'critical',
      fingerprint: '',
    },
  });

  const mutation = useMutation({
    mutationFn: async (values) => {
      const { data } = await api.post('/alerts', {
        ...values,
        source: 'deploylens-demo',
        occurredAt: new Date().toISOString(),
        fingerprint: values.fingerprint || undefined,
      });
      return data.data;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
      reset();
      onOpenChange(false);

      if (result.deduplicated) {
        toast.info('Alert grouped into existing active incident');
      } else if (result.incident?.correlation) {
        toast.success('Incident opened with a possible recent deployment match');
      } else {
        toast.success('Incident opened (no recent deployment match found)');
      }
      if (result.incident?._id) {
        navigate(`/incidents/${result.incident._id}`);
      }
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Send Demo Alert</DialogTitle>
          <DialogDescription>
            Submits a simulated alert to <code className="font-mono">POST /api/v1/alerts</code> to test
            deduplication and deployment correlation. Does not connect to an external monitor.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit((vals) => mutation.mutateAsync(vals))} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="al-service">Service</Label>
              <NativeSelect id="al-service" {...register('serviceId')}>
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
              <Label htmlFor="al-env">Environment</Label>
              <NativeSelect id="al-env" {...register('environment')}>
                {ENVIRONMENTS.map((e) => (
                  <option key={e.value} value={e.value}>
                    {e.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="al-title">Alert title</Label>
            <Input id="al-title" placeholder="Elevated API latency" {...register('title')} />
            {errors.title && <p className="text-xs text-red-400">{errors.title.message}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="al-sev">Severity</Label>
              <NativeSelect id="al-sev" {...register('severity')}>
                {SEVERITIES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="al-fp">Fingerprint (optional)</Label>
              <Input id="al-fp" placeholder="auto-generated if blank" {...register('fingerprint')} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="al-msg">Message</Label>
            <Textarea id="al-msg" placeholder="p95 latency crossed configured threshold..." {...register('message')} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || mutation.isPending}>
              {mutation.isPending ? 'Submitting...' : 'Send demo alert'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function IncidentsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [environment, setEnvironment] = useState('');
  const [page, setPage] = useState(1);
  const [alertOpen, setAlertOpen] = useState(false);

  const { data: servicesData } = useQuery({
    queryKey: ['services', 'selector'],
    queryFn: async () => {
      const { data } = await api.get('/services?limit=100');
      return data.data.services;
    },
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['incidents', search, status, severity, environment, page],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('search', search.trim());
      if (status) params.set('status', status);
      if (severity) params.set('severity', severity);
      if (environment) params.set('environment', environment);
      const { data: res } = await api.get(`/incidents?${params.toString()}`);
      return res;
    },
  });

  const incidents = data?.data?.incidents || [];
  const services = servicesData || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incidents"
        description="Alert-triggered incidents with fingerprint deduplication and possible recent deployment matches."
        actions={
          <Button onClick={() => setAlertOpen(true)} disabled={services.length === 0}>
            <BellPlus className="h-4 w-4" />
            Send demo alert
          </Button>
        }
      />

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search key, title, or fingerprint..."
              className="pl-9"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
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
            <option value="active">Active only</option>
            {INCIDENT_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            className="md:w-[140px]"
            aria-label="Filter by severity"
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All severities</option>
            {SEVERITIES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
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
        </CardContent>
      </Card>

      {isLoading ? (
        <SkeletonTable rows={6} columns={6} />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : incidents.length === 0 ? (
        <EmptyState
          icon={AlertOctagon}
          title="No incidents found"
          description="Send a simulated alert to inspect deduplication and deployment matching."
          action={
            services.length > 0 ? (
              <Button onClick={() => setAlertOpen(true)}>
                <BellPlus className="h-4 w-4" />
                Send demo alert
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
                  <TableHead>Incident</TableHead>
                  <TableHead>Service / Env</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Correlation</TableHead>
                  <TableHead>Alerts</TableHead>
                  <TableHead>Assignee</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {incidents.map((inc) => (
                  <TableRow key={inc._id}>
                    <TableCell>
                      <Link
                        to={`/incidents/${inc._id}`}
                        className="font-medium text-foreground hover:text-primary block"
                      >
                        {inc.title}
                      </Link>
                      <div className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                        {inc.incidentKey} · {formatRelativeTime(inc.openedAt)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs font-medium">{inc.service?.name}</div>
                      <div className="mt-1">
                        <EnvironmentBadge environment={inc.environment} />
                      </div>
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
                    <TableCell>
                      <Badge variant="outline" className="font-mono">
                        {inc.alertCount}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {inc.assignee?.name || 'Unassigned'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <Pagination meta={data?.meta} onPageChange={setPage} />
        </>
      )}

      <SimulateAlertDialog open={alertOpen} onOpenChange={setAlertOpen} services={services} />
    </div>
  );
}

