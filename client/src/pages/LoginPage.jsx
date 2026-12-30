import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Activity,
  Check,
  Copy,
  GitCommitHorizontal,
  KeyRound,
  LogIn,
  Shield,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/features/auth/AuthContext';
import { getErrorMessage } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const DEMO_ACCOUNTS = [
  {
    role: 'Admin',
    badgeVariant: 'default',
    icon: Shield,
    permissions: 'Manage services, deployments, alerts & incidents',
    email: 'admin@deploylens.dev',
    password: 'DemoUser@123',
  },
  {
    role: 'Engineer',
    badgeVariant: 'secondary',
    icon: UserIcon,
    permissions: 'View services, log deployments & resolve incidents',
    email: 'engineer@deploylens.dev',
    password: 'DemoUser@123',
  },
];

function CopyMini({ value, label }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label} copied`);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Clipboard unavailable');
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`Copy ${label}`}
      className="inline-flex h-6 w-6 items-center justify-center rounded border border-border bg-background/70 text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
    >
      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

export function LoginPage() {
  const { login, register: registerAccount } = useAuth();
  const [mode, setMode] = useState('login');
  const [serverError, setServerError] = useState('');
  const [quickSigningIn, setQuickSigningIn] = useState('');

  const { data: health } = useQuery({
    queryKey: ['health', 'login'],
    queryFn: async () => {
      const { data } = await api.get('/health');
      return data.data;
    },
    retry: false,
  });

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(mode === 'login' ? loginSchema : registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      if (mode === 'login') {
        await login({ email: values.email, password: values.password });
        toast.success('Welcome back to DeployLens');
      } else {
        await registerAccount(values);
        toast.success('Account created as engineer');
      }
    } catch (err) {
      setServerError(getErrorMessage(err, 'Authentication failed'));
    }
  };

  const handleQuickFill = (account) => {
    setMode('login');
    setServerError('');
    setValue('email', account.email, { shouldValidate: true });
    setValue('password', account.password, { shouldValidate: true });
    toast.info(`Filled ${account.role} credentials`);
  };

  const handleQuickSignIn = async (account) => {
    setMode('login');
    setServerError('');
    setQuickSigningIn(account.role);
    setValue('email', account.email, { shouldValidate: true });
    setValue('password', account.password, { shouldValidate: true });
    try {
      await login({ email: account.email, password: account.password });
      toast.success(`Signed in as ${account.role}`);
    } catch (err) {
      setServerError(getErrorMessage(err, 'Demo sign-in failed'));
    } finally {
      setQuickSigningIn('');
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setServerError('');
    reset();
  };

  const apiHealthy = health?.status === 'ok';

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-background text-foreground">
      {/* Left overview panel */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between border-r border-border bg-card/40 bg-ops-grid p-10 xl:p-14">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/15 border border-primary/35 text-primary">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="8" />
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3M12 19v3M2 12h3M19 12h3" strokeLinecap="round" />
              </svg>
            </div>
            <div>
              <div className="text-base font-semibold tracking-tight leading-none">DeployLens</div>
              <div className="text-[11px] text-muted-foreground mt-1">
                Release Reliability & Incident Correlation
              </div>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/90 px-3 py-1 text-[11px] text-muted-foreground">
            <span
              className={`h-2 w-2 rounded-full ${
                apiHealthy ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            {apiHealthy ? 'API connected' : 'Connecting API…'}
          </div>
        </div>

        <div className="max-w-xl space-y-8">
          <div className="space-y-4">
            <Badge variant="default" className="text-[11px] px-2.5 py-0.5">
              Interactive Operations Prototype
            </Badge>
            <h1 className="text-3xl xl:text-4xl font-semibold tracking-tight leading-[1.15] text-foreground">
              Release history and incident evidence in one calm console.
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-lg">
              Track service inventory, record deployments manually or via protected webhooks, group
              duplicate alerts, and surface possible recent deployment matches for human investigation.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 max-w-lg">
            <div className="rounded-lg border border-border bg-card/85 p-3.5">
              <div className="text-[11px] text-muted-foreground">Correlation window</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">
                {health?.correlationWindowMinutes ?? 15} min
              </div>
            </div>
            <div className="rounded-lg border border-border bg-card/85 p-3.5">
              <div className="text-[11px] text-muted-foreground">Alert handling</div>
              <div className="mt-1 text-lg font-semibold">Deduped</div>
            </div>
            <div className="rounded-lg border border-border bg-card/85 p-3.5">
              <div className="text-[11px] text-muted-foreground">Access control</div>
              <div className="mt-1 text-lg font-semibold">JWT + RBAC</div>
            </div>
          </div>

          <div className="space-y-3 text-xs text-muted-foreground pt-1">
            <div className="flex items-center gap-2.5">
              <GitCommitHorizontal className="h-4 w-4 text-primary shrink-0" />
              <span>Matches are labeled as possible recent deployment matches — never proven root cause</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Activity className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Live database-backed KPIs, MTTR tracking, and full incident audit timeline</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-amber-400 shrink-0" />
              <span>Bcrypt password hashes, Zod validation, and timing-safe webhook verification</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Independent MERN prototype · Simulated demo events only</span>
          <span className="font-mono">v1.0.0</span>
        </div>
      </div>

      {/* Right auth + demo access panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10 bg-background">
        <div className="w-full max-w-md space-y-4">
          {/* Mobile header */}
          <div className="lg:hidden flex items-center justify-between pb-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/15 border border-primary/30 text-primary">
                <GitCommitHorizontal className="h-4 w-4" />
              </div>
              <span className="text-base font-semibold tracking-tight">DeployLens</span>
            </div>
            <Badge variant="outline" className="text-[10px]">
              Prototype
            </Badge>
          </div>

          <Card className="border-border bg-card shadow-lg">
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-lg">
                  {mode === 'login' ? 'Sign in to Console' : 'Create Engineer Account'}
                </CardTitle>
                <div className="inline-flex rounded-md border border-border bg-background/60 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className={`rounded px-2.5 py-1 font-medium transition-colors ${
                      mode === 'login'
                        ? 'bg-secondary text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className={`rounded px-2.5 py-1 font-medium transition-colors ${
                      mode === 'register'
                        ? 'bg-secondary text-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Register
                  </button>
                </div>
              </div>
              <CardDescription>
                {mode === 'login'
                  ? 'Use the seeded prototype credentials below or enter your account.'
                  : 'Public registration provisions an engineer role account.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Full name</Label>
                    <Input id="name" placeholder="Jane Doe" {...register('name')} />
                    {errors.name && <p className="text-xs text-red-400">{errors.name.message}</p>}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="email">Email address</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="admin@deploylens.dev"
                    {...register('email')}
                  />
                  {errors.email && <p className="text-xs text-red-400">{errors.email.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder="••••••••••"
                    {...register('password')}
                  />
                  {errors.password && <p className="text-xs text-red-400">{errors.password.message}</p>}
                </div>

                {serverError && (
                  <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {serverError}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={isSubmitting || Boolean(quickSigningIn)}>
                  <LogIn className="h-4 w-4" />
                  {isSubmitting
                    ? mode === 'login'
                      ? 'Signing in…'
                      : 'Creating account…'
                    : mode === 'login'
                      ? 'Sign in'
                      : 'Create account'}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Prominent Prototype Demo Credentials Card */}
          <Card className="border-primary/30 bg-primary/[0.04]">
            <CardHeader className="pb-3 pt-4 px-4">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-xs font-semibold flex items-center gap-1.5 text-blue-300">
                  <KeyRound className="h-3.5 w-3.5" />
                  Prototype Demo Credentials
                </CardTitle>
                <Badge variant="outline" className="text-[10px] border-primary/30 text-blue-300">
                  Seeded Accounts
                </Badge>
              </div>
              <CardDescription className="text-[11px]">
                Displayed for prototype testing only — use one-click sign-in or copy credentials.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-4 pb-4 space-y-2.5">
              {DEMO_ACCOUNTS.map((account) => {
                const Icon = account.icon;
                const isBusy = quickSigningIn === account.role;
                return (
                  <div
                    key={account.role}
                    className="rounded-md border border-border bg-card/90 p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
                          <Badge variant={account.badgeVariant}>{account.role}</Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1">
                          {account.permissions}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          disabled={Boolean(quickSigningIn)}
                          onClick={() => handleQuickFill(account)}
                        >
                          Fill
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2.5 text-[11px]"
                          disabled={Boolean(quickSigningIn)}
                          onClick={() => handleQuickSignIn(account)}
                        >
                          {isBusy ? 'Entering…' : 'Sign in'}
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 pt-1 border-t border-border/70 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground w-16 shrink-0">Email</span>
                        <code className="flex-1 truncate rounded bg-background/80 px-2 py-0.5 font-mono text-foreground">
                          {account.email}
                        </code>
                        <CopyMini value={account.email} label={`${account.role} email`} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground w-16 shrink-0">Password</span>
                        <code className="flex-1 truncate rounded bg-background/80 px-2 py-0.5 font-mono text-foreground">
                          {account.password}
                        </code>
                        <CopyMini value={account.password} label={`${account.role} password`} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
