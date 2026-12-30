import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertOctagon,
  Boxes,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Rocket,
  Settings,
  Shield,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/features/auth/AuthContext';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/services', label: 'Services', icon: Boxes },
  { to: '/deployments', label: 'Deployments', icon: Rocket },
  { to: '/incidents', label: 'Incidents', icon: AlertOctagon, showActiveBadge: true },
  { to: '/activity', label: 'Activity', icon: Activity },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function BrandMark({ collapsed }) {
  return (
    <Link to="/dashboard" className="flex items-center gap-2.5 px-1.5 min-w-0">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/15 border border-primary/35 text-primary">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" strokeLinecap="round" />
        </svg>
      </div>
      {!collapsed && (
        <div className="leading-tight truncate">
          <div className="text-sm font-semibold tracking-tight text-foreground">DeployLens</div>
          <div className="text-[10px] text-muted-foreground">Reliability Console</div>
        </div>
      )}
    </Link>
  );
}

function getPageTitle(pathname) {
  if (pathname.startsWith('/services/')) return 'Service Detail';
  if (pathname.startsWith('/incidents/')) return 'Incident Investigation';
  const match = NAV_ITEMS.find((item) => pathname.startsWith(item.to));
  return match?.label || 'Overview';
}

export function AppShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const { data } = await api.get('/health');
      return data.data;
    },
    refetchInterval: 30_000,
    retry: false,
  });

  const { data: activeMeta } = useQuery({
    queryKey: ['incidents', 'active-count'],
    queryFn: async () => {
      const { data } = await api.get('/incidents?status=active&limit=1');
      return data.meta?.total ?? 0;
    },
    refetchInterval: 30_000,
  });

  const activeIncidents = typeof activeMeta === 'number' ? activeMeta : 0;
  const apiHealthy = health?.status === 'ok';

  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden md:flex flex-col border-r border-border bg-card/80 transition-all duration-200 shrink-0 sticky top-0 h-screen',
          collapsed ? 'w-[68px]' : 'w-[240px]'
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-border px-2.5">
          <BrandMark collapsed={collapsed} />
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden md:flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground shrink-0"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-2.5 overflow-y-auto" aria-label="Main navigation">
          {!collapsed && (
            <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              Operations
            </div>
          )}
          {NAV_ITEMS.map(({ to, label, icon: Icon, showActiveBadge }) => (
            <NavLink
              key={to}
              to={to}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary/15 text-blue-300 border border-primary/25'
                    : 'text-muted-foreground border border-transparent hover:bg-accent hover:text-foreground',
                  collapsed && 'justify-center px-0'
                )
              }
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{label}</span>}
              </span>
              {!collapsed && showActiveBadge && activeIncidents > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500/15 border border-red-500/30 px-1.5 text-[10px] font-semibold text-red-400 tabular-nums">
                  {activeIncidents}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-border p-3 space-y-2">
          {!collapsed ? (
            <div className="rounded-md bg-muted/50 border border-border px-3 py-2.5 text-[11px] text-muted-foreground">
              <div className="font-medium text-foreground/90 flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-primary" />
                Heuristic Correlation
              </div>
              <div className="mt-1 leading-snug">
                Matches indicate {health?.correlationWindowMinutes ?? 15}-minute time proximity, not proven root cause.
              </div>
            </div>
          ) : (
            <div className="flex justify-center" title="Prototype console — heuristic matching">
              <Shield className="h-4 w-4 text-muted-foreground" />
            </div>
          )}
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/75" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-64 flex-col bg-card border-r border-border">
            <div className="flex h-14 items-center justify-between border-b border-border px-3">
              <BrandMark collapsed={false} />
              <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <X className="h-4 w-4" />
              </Button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map(({ to, label, icon: Icon, showActiveBadge }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center justify-between gap-2.5 rounded-md px-3 py-2 text-sm font-medium',
                      isActive
                        ? 'bg-primary/15 text-blue-300 border border-primary/25'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                    )
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </span>
                  {showActiveBadge && activeIncidents > 0 && (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500/15 border border-red-500/30 px-1.5 text-[10px] font-semibold text-red-400 tabular-nums">
                      {activeIncidents}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/90 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-muted-foreground hidden sm:inline">DeployLens</span>
              <span className="text-muted-foreground/50 hidden sm:inline">/</span>
              <span className="font-semibold text-foreground truncate">{getPageTitle(location.pathname)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-muted-foreground"
              title="Live API health check"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiHealthy ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {apiHealthy ? 'API online' : 'Checking API'}
            </div>
            <Badge variant="outline" className="hidden lg:inline-flex text-[10px]">
              Prototype · Demo Mode
            </Badge>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-left hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/20 text-[11px] font-semibold text-blue-300">
                    {initials}
                  </span>
                  <span className="hidden sm:block leading-tight">
                    <span className="block text-xs font-medium text-foreground">{user?.name}</span>
                    <span className="block text-[10px] text-muted-foreground capitalize">{user?.role}</span>
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                  <div>{user?.name}</div>
                  <div className="text-[11px] font-normal text-muted-foreground">{user?.email}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/settings">
                    <UserIcon className="h-3.5 w-3.5" />
                    Settings & Credentials
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-red-400 focus:text-red-400">
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
