import { useQuery } from '@tanstack/react-query';
import { KeyRound, ShieldCheck, Webhook } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/features/auth/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/common/PageFeedback';
import { CopyButton } from '@/components/common/CopyButton';

const SAMPLE_ALERT_CURL = `curl -X POST http://localhost:5000/api/v1/webhooks/alerts \\
  -H "Content-Type: application/json" \\
  -H "x-webhook-secret: <YOUR_WEBHOOK_SECRET>" \\
  -d '{
    "source": "deploylens-demo",
    "serviceSlug": "payment-api",
    "environment": "production",
    "title": "Elevated API latency",
    "message": "p95 latency exceeded threshold",
    "severity": "critical",
    "fingerprint": "payment-api-production-high-latency"
  }'`;

const SAMPLE_DEPLOY_CURL = `curl -X POST http://localhost:5000/api/v1/webhooks/deployments \\
  -H "Content-Type: application/json" \\
  -H "x-webhook-secret: <YOUR_WEBHOOK_SECRET>" \\
  -d '{
    "serviceSlug": "payment-api",
    "environment": "production",
    "version": "v2.15.0",
    "commitSha": "7a4b9c1",
    "branch": "main",
    "actor": "ci-bot",
    "status": "success"
  }'`;

export function SettingsPage() {
  const { user } = useAuth();
  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const { data } = await api.get('/health');
      return data.data;
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Account details, prototype demo credentials, system health, and protected webhook examples."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Profile & Role
            </CardTitle>
            <CardDescription>Server-enforced permissions for your session</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Name</span>
              <span className="font-medium">{user?.name}</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Email</span>
              <span className="font-mono text-xs">{user?.email}</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Role</span>
              <Badge variant={user?.role === 'admin' ? 'default' : 'secondary'} className="capitalize">
                {user?.role}
              </Badge>
            </div>
            <div className="text-xs text-muted-foreground pt-1">
              {user?.role === 'admin'
                ? 'Admins can create, edit, and deactivate services in addition to working on deployments and incidents.'
                : 'Engineers can view services, record deployments, simulate alerts, and investigate/resolve incidents.'}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>API Runtime Status</CardTitle>
            <CardDescription>Live configuration reported by /api/v1/health</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">API Status</span>
              <Badge variant={health?.status === 'ok' ? 'success' : 'critical'}>
                {health?.status || 'checking...'}
              </Badge>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Database</span>
              <span className="font-mono text-xs">{health?.database || '—'}</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Correlation Window</span>
              <span className="font-mono text-xs">
                {health?.correlationWindowMinutes ?? 15} minutes
              </span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Environment</span>
              <span className="font-mono text-xs">{health?.environment || '—'}</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">Slack Alerts</span>
              <Badge variant={health?.notifications?.slackConfigured ? 'success' : 'outline'}>
                {health?.notifications?.slackConfigured ? 'configured' : 'not set'}
              </Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Discord Alerts</span>
              <Badge variant={health?.notifications?.discordConfigured ? 'success' : 'outline'}>
                {health?.notifications?.discordConfigured ? 'configured' : 'not set'}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Prototype Demo Accounts Card */}
      <Card className="border-primary/30 bg-primary/[0.04]">
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="flex items-center gap-2 text-blue-300">
              <KeyRound className="h-4 w-4" />
              Prototype Demo Accounts
            </CardTitle>
            <Badge variant="outline" className="border-primary/30 text-blue-300 text-[10px]">
              Seeded Local Prototype Only
            </Badge>
          </div>
          <CardDescription>
            Shown here intentionally for prototype evaluation. Remove or change passwords before any public deployment.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-md border border-border bg-card p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <Badge variant="default">Admin</Badge>
              <CopyButton text="admin@deploylens.dev / DemoUser@123" label="Copy both" />
            </div>
            <div className="font-mono space-y-1 text-foreground">
              <div><span className="text-muted-foreground">Email:</span> admin@deploylens.dev</div>
              <div><span className="text-muted-foreground">Password:</span> DemoUser@123</div>
            </div>
          </div>
          <div className="rounded-md border border-border bg-card p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <Badge variant="secondary">Engineer</Badge>
              <CopyButton text="engineer@deploylens.dev / DemoUser@123" label="Copy both" />
            </div>
            <div className="font-mono space-y-1 text-foreground">
              <div><span className="text-muted-foreground">Email:</span> engineer@deploylens.dev</div>
              <div><span className="text-muted-foreground">Password:</span> DemoUser@123</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Webhook className="h-4 w-4 text-primary" />
            Protected Webhook Reference
          </CardTitle>
          <CardDescription>
            Webhook secrets are configured via <code className="font-mono">WEBHOOK_SECRET</code> in{' '}
            <code className="font-mono">server/.env</code> and are never exposed in the browser.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-foreground">
                POST /api/v1/webhooks/deployments
              </span>
              <CopyButton text={SAMPLE_DEPLOY_CURL} label="Copy curl" />
            </div>
            <pre className="rounded-md border border-border bg-background/80 p-3.5 text-[11px] font-mono text-slate-300 overflow-x-auto">
              {SAMPLE_DEPLOY_CURL}
            </pre>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-foreground">
                POST /api/v1/webhooks/alerts
              </span>
              <CopyButton text={SAMPLE_ALERT_CURL} label="Copy curl" />
            </div>
            <pre className="rounded-md border border-border bg-background/80 p-3.5 text-[11px] font-mono text-slate-300 overflow-x-auto">
              {SAMPLE_ALERT_CURL}
            </pre>
          </div>
          <div className="rounded-md border border-border bg-background/50 p-3 text-xs text-muted-foreground space-y-1">
            <div className="font-medium text-foreground">Built-in monitoring adapters</div>
            <div>
              • Prometheus Alertmanager: <code className="font-mono text-blue-300">POST /api/v1/webhooks/alerts/alertmanager</code>
            </div>
            <div>
              • Sentry: <code className="font-mono text-blue-300">POST /api/v1/webhooks/alerts/sentry</code>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
