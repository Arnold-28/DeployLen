import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Clock,
  Flame,
  GitCommitHorizontal,
  RefreshCw,
  Rocket,
  TrendingDown,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/lib/api';
import { ENVIRONMENTS } from '@/lib/constants';
import {
  formatDurationMinutes,
  formatRelativeTime,
  formatShortDate,
  getErrorMessage,
} from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { NativeSelect } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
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
  DeploymentStatusBadge,
  EnvironmentBadge,
  IncidentStatusBadge,
  SeverityBadge,
} from '@/components/common/StatusBadges';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/PageFeedback';

function KpiCard({ title, value, subtitle, icon: Icon, accent = 'text-primary', borderAccent = 'border-t-primary/50' }) {
  return (
    <Card className={`border-t-2 ${borderAccent} transition-colors hover:bg-card/90`}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {title}
            </p>
            <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              {value}
            </div>
            {subtitle && (
              <p className="mt-1.5 text-[11px] text-muted-foreground leading-snug">{subtitle}</p>
            )}
          </div>
          <div className={`rounded-md border border-border bg-muted/40 p-2 shrink-0 ${accent}`}>
            <Icon className="h-4 w-4" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const SEVERITY_COLORS = {
  critical: '#ef4444',
  warning: '#f59e0b',
  info: '#38bdf8',
};

const STATUS_META = {
  open: { label: 'Open', color: 'bg-red-500' },
  acknowledged: { label: 'Acknowledged', color: 'bg-amber-500' },
  investigating: { label: 'Investigating', color: 'bg-blue-500' },
  resolved: { label: 'Resolved', color: 'bg-emerald-500' },
};

export function DashboardPage() {
  const [days, setDays] = useState('14');
  const [environment, setEnvironment] = useState('');
  const [serviceId, setServiceId] = useState('');

  const { data: servicesData } = useQuery({
    queryKey: ['services', 'selector'],
    queryFn: async () => {
      const { data } = await api.get('/services?limit=100');
      return data.data.services;
    },
  });

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['analytics', 'overview', days, environment, serviceId],
    queryFn: async () => {
      const params = new URLSearchParams({ days });
      if (environment) params.set('environment', environment);
      if (serviceId) params.set('service', serviceId);
      const { data: res } = await api.get(`/analytics/overview?${params.toString()}`);
      return res.data;
    },
  });

  const kpis = data?.kpis;
  const deployChartData = (data?.charts?.deploymentsByDay || []).map((item) => ({
    ...item,
    label: formatShortDate(item.date),
  }));
  const severityData = data?.charts?.incidentsBySeverity || [];
  const statusData = data?.charts?.incidentsByStatus || [];
  const statusTotal = statusData.reduce((sum, item) => sum + item.count, 0) || 1;
  const recentActivity = data?.recentActivity || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reliability Overview"
        description="Live database-backed metrics across services, deployments, and incident correlation."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <NativeSelect
              aria-label="Date range"
              className="w-[132px]"
              value={days}
              onChange={(e) => setDays(e.target.value)}
            >
              <option value="7">Last 7 days</option>
              <option value="14">Last 14 days</option>
              <option value="30">Last 30 days</option>
            </NativeSelect>
            <NativeSelect
              aria-label="Environment filter"
              className="w-[145px]"
              value={environment}
              onChange={(e) => setEnvironment(e.target.value)}
            >
              <option value="">All environments</option>
              {ENVIRONMENTS.map((env) => (
                <option key={env.value} value={env.value}>
                  {env.label}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Service filter"
              className="w-[165px]"
              value={serviceId}
              onChange={(e) => setServiceId(e.target.value)}
            >
              <option value="">All services</option>
              {(servicesData || []).map((svc) => (
                <option key={svc._id} value={svc._id}>
                  {svc.name}
                </option>
              ))}
            </NativeSelect>
            <Button
              variant="outline"
              size="icon"
              onClick={() => refetch()}
              title="Refresh metrics"
              disabled={isFetching}
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        }
      />

      {isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : (
        <>
          {/* KPI strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <Card key={i}>
                  <CardContent className="p-5 space-y-2">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-7 w-16" />
                    <Skeleton className="h-3 w-28" />
                  </CardContent>
                </Card>
              ))
            ) : (
              <>
                <KpiCard
                  title="Active Incidents"
                  value={kpis?.activeIncidents ?? 0}
                  subtitle={`${kpis?.correlatedIncidents ?? 0} w/ possible deploy match`}
                  icon={AlertOctagon}
                  accent={kpis?.activeIncidents > 0 ? 'text-amber-400' : 'text-emerald-400'}
                  borderAccent={kpis?.activeIncidents > 0 ? 'border-t-amber-500/70' : 'border-t-emerald-500/70'}
                />
                <KpiCard
                  title="Critical Incidents"
                  value={kpis?.criticalIncidents ?? 0}
                  subtitle="Unresolved critical severity"
                  icon={Flame}
                  accent={kpis?.criticalIncidents > 0 ? 'text-red-400' : 'text-muted-foreground'}
                  borderAccent={kpis?.criticalIncidents > 0 ? 'border-t-red-500/75' : 'border-t-border'}
                />
                <KpiCard
                  title="Deployments"
                  value={kpis?.totalDeployments ?? 0}
                  subtitle={`Across ${kpis?.totalServices ?? 0} active services`}
                  icon={Rocket}
                  accent="text-primary"
                  borderAccent="border-t-blue-500/70"
                />
                <KpiCard
                  title="Failure Rate"
                  value={`${kpis?.deploymentFailureRate ?? 0}%`}
                  subtitle={`${kpis?.failedDeployments ?? 0} failed or rolled back`}
                  icon={TrendingDown}
                  accent={kpis?.deploymentFailureRate > 15 ? 'text-red-400' : 'text-emerald-400'}
                  borderAccent={kpis?.deploymentFailureRate > 15 ? 'border-t-red-500/70' : 'border-t-emerald-500/70'}
                />
                <KpiCard
                  title="MTTR"
                  value={formatDurationMinutes(kpis?.mttrMinutes)}
                  subtitle={`${kpis?.resolvedIncidents ?? 0} resolved in window`}
                  icon={Clock}
                  accent="text-sky-400"
                  borderAccent="border-t-sky-500/70"
                />
              </>
            )}
          </div>

          {/* Primary Charts */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle>Deployments by Day & Outcome</CardTitle>
                <CardDescription>
                  Daily distribution of successful, failed, and rolled-back releases
                </CardDescription>
              </CardHeader>
              <CardContent className="h-[280px]">
                {isLoading ? (
                  <Skeleton className="h-full w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={deployChartData} margin={{ top: 10, right: 8, left: -22, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 22% 16%)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: 'hsl(215 18% 60%)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: 'hsl(215 18% 60%)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'hsl(220 26% 15% / 0.5)' }}
                        contentStyle={{
                          backgroundColor: 'hsl(224 38% 10%)',
                          borderColor: 'hsl(220 22% 20%)',
                          borderRadius: '6px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend
                        iconType="circle"
                        iconSize={8}
                        wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                      />
                      <Bar dataKey="success" stackId="a" fill="#10b981" name="Success" />
                      <Bar dataKey="rolled_back" stackId="a" fill="#f59e0b" name="Rolled back" />
                      <Bar dataKey="failed" stackId="a" fill="#ef4444" name="Failed" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Incidents by Severity</CardTitle>
                <CardDescription>
                  Correlation window: {data?.correlationWindowMinutes ?? 15} min
                </CardDescription>
              </CardHeader>
              <CardContent className="h-[280px]">
                {isLoading ? (
                  <Skeleton className="h-full w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={severityData} margin={{ top: 10, right: 8, left: -22, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 22% 16%)" vertical={false} />
                      <XAxis
                        dataKey="severity"
                        tick={{ fill: 'hsl(215 18% 60%)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: 'hsl(215 18% 60%)', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'hsl(220 26% 15% / 0.5)' }}
                        contentStyle={{
                          backgroundColor: 'hsl(224 38% 10%)',
                          borderColor: 'hsl(220 22% 20%)',
                          borderRadius: '6px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" name="Incidents" radius={[4, 4, 0, 0]}>
                        {severityData.map((entry) => (
                          <Cell
                            key={entry.severity}
                            fill={SEVERITY_COLORS[entry.severity] || '#64748b'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Status breakdown + Activity rail */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Incident Workflow State</CardTitle>
                <CardDescription>Distribution across lifecycle stages</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3.5">
                {isLoading ? (
                  <Skeleton className="h-32 w-full" />
                ) : (
                  statusData.map((row) => {
                    const meta = STATUS_META[row.status] || { label: row.status, color: 'bg-slate-500' };
                    const pct = Math.round((row.count / statusTotal) * 100);
                    return (
                      <div key={row.status} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-foreground/90">{meta.label}</span>
                          <span className="text-muted-foreground tabular-nums">
                            {row.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-muted overflow-hidden">
                          <div
                            className={`h-full rounded-full ${meta.color} transition-all`}
                            style={{ width: `${row.count > 0 ? Math.max(6, pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-primary" />
                    Recent Operations Feed
                  </CardTitle>
                  <CardDescription>Latest correlated alerts, deployments, and status changes</CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/activity">
                    Full log <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="divide-y divide-border/60 pt-0">
                {isLoading ? (
                  <Skeleton className="h-36 w-full" />
                ) : recentActivity.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">No recent activity logged.</p>
                ) : (
                  recentActivity.slice(0, 5).map((item) => (
                    <div key={item._id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {item.action}
                          </Badge>
                          <span className="font-medium text-foreground">
                            {item.actor?.name || item.actorLabel || 'System'}
                          </span>
                        </div>
                        <p className="text-muted-foreground line-clamp-1">{item.message}</p>
                      </div>
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Recent tables */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Recent Incidents</CardTitle>
                  <CardDescription>Latest alert-triggered investigations</CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/incidents">
                    View all <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {!isLoading && (!data?.recentIncidents || data.recentIncidents.length === 0) ? (
                  <div className="p-6">
                    <EmptyState
                      icon={AlertOctagon}
                      title="No incidents in this view"
                      description="Send a simulated alert from the Incidents page to verify correlation."
                    />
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
                      {(data?.recentIncidents || []).map((inc) => (
                        <TableRow key={inc._id}>
                          <TableCell>
                            <Link
                              to={`/incidents/${inc._id}`}
                              className="font-medium text-foreground hover:text-primary block leading-snug"
                            >
                              {inc.title}
                            </Link>
                            <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono">{inc.incidentKey}</span>
                              <span>·</span>
                              <span>{inc.service?.name}</span>
                              <span>·</span>
                              <span>{formatRelativeTime(inc.openedAt)}</span>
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
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle>Recent Deployments</CardTitle>
                  <CardDescription>Manual and webhook deployment events</CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/deployments">
                    View all <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {!isLoading && (!data?.recentDeployments || data.recentDeployments.length === 0) ? (
                  <div className="p-6">
                    <EmptyState
                      icon={GitCommitHorizontal}
                      title="No deployments recorded"
                      description="Record a deployment manually or via the webhook endpoint."
                    />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Service / Release</TableHead>
                        <TableHead>Environment</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>When</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(data?.recentDeployments || []).map((dep) => (
                        <TableRow key={dep._id}>
                          <TableCell>
                            <div className="font-medium text-foreground">
                              {dep.service?.name || 'Service'}{' '}
                              <span className="font-mono text-xs text-blue-300">{dep.version}</span>
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              {dep.actor} · {dep.source}
                              {dep.commitSha ? ` · ${dep.commitSha.slice(0, 7)}` : ''}
                            </div>
                          </TableCell>
                          <TableCell>
                            <EnvironmentBadge environment={dep.environment} />
                          </TableCell>
                          <TableCell>
                            <DeploymentStatusBadge status={dep.status} />
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {formatRelativeTime(dep.deployedAt)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
