import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { IncidentDetailPage } from '@/pages/IncidentDetailPage';
import { IncidentsPage } from '@/pages/IncidentsPage';
import { LoginPage } from '@/pages/LoginPage';

let mockAuthState = {};

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

function renderWithProviders(ui, { route = '/', path = '*', authValue } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  mockAuthState = {
    user: { _id: 'u1', name: 'Arnold Admin', email: 'admin@deploylens.dev', role: 'admin' },
    token: 'jwt-token',
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    ...authValue,
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('LoginPage integration', () => {
  it('shows server error on failed login and calls login() on valid submission', async () => {
    api.get.mockResolvedValue({
      data: { data: { status: 'ok', correlationWindowMinutes: 15 } },
    });

    const loginMock = vi
      .fn()
      .mockRejectedValueOnce({ response: { data: { message: 'Invalid email or password' } } })
      .mockResolvedValueOnce({ name: 'Admin' });

    renderWithProviders(<LoginPage />, {
      authValue: { isAuthenticated: false, user: null, token: null, login: loginMock },
    });

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'admin@deploylens.dev' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'wrongpass' },
    });
    const submitButton = screen
      .getAllByRole('button', { name: /^sign in$/i })
      .find((btn) => btn.getAttribute('type') === 'submit');
    fireEvent.click(submitButton);

    expect(await screen.findByText(/invalid email or password/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'DemoUser@123' },
    });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledTimes(2);
      expect(loginMock).toHaveBeenLastCalledWith({
        email: 'admin@deploylens.dev',
        password: 'DemoUser@123',
      });
    });
  });
});

describe('IncidentDetailPage resolution validation', () => {
  it('requires a resolution summary of at least 5 characters before resolving', async () => {
    const mockIncident = {
      _id: 'inc-1',
      incidentKey: 'INC-0007',
      title: 'Checkout 5xx spike',
      summary: 'Error rate spiked after ramp.',
      severity: 'critical',
      status: 'investigating',
      environment: 'production',
      fingerprint: 'checkout-5xx',
      alertCount: 3,
      openedAt: '2026-12-30T10:00:00.000Z',
      acknowledgedAt: '2026-12-30T10:05:00.000Z',
      resolvedAt: null,
      service: { _id: 'svc-1', name: 'Payment API', slug: 'payment-api' },
      assignee: null,
      correlation: null,
      alerts: [],
    };

    api.get.mockImplementation(async (url) => {
      if (url === '/incidents/inc-1') {
        return { data: { data: { incident: mockIncident, timeline: [] } } };
      }
      if (url === '/auth/users') {
        return { data: { data: { users: [] } } };
      }
      throw new Error(`Unexpected GET ${url}`);
    });
    api.patch.mockResolvedValue({
      data: { data: { incident: { ...mockIncident, status: 'resolved' } } },
    });

    renderWithProviders(<IncidentDetailPage />, {
      route: '/incidents/inc-1',
      path: '/incidents/:id',
    });

    expect(await screen.findByText('Checkout 5xx spike')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /resolve/i }));

    const confirmBtn = await screen.findByRole('button', { name: /confirm resolution/i });
    const summaryInput = screen.getByLabelText(/resolution summary/i);

    expect(confirmBtn).toBeDisabled();

    fireEvent.change(summaryInput, { target: { value: 'ok' } });
    expect(screen.getByText(/enter at least 5 characters/i)).toBeInTheDocument();
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(summaryInput, {
      target: { value: 'Rolled back v2.4.0 and verified error rate returned to baseline.' },
    });
    expect(confirmBtn).not.toBeDisabled();

    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/incidents/inc-1/status', {
        status: 'resolved',
        resolutionSummary: 'Rolled back v2.4.0 and verified error rate returned to baseline.',
      });
    });
  });
});

describe('IncidentsPage filtering', () => {
  it('passes search, status, and severity filters as query params and renders results', async () => {
    api.get.mockImplementation(async (url) => {
      if (url.startsWith('/services')) {
        return {
          data: {
            data: { services: [{ _id: 'svc-1', name: 'Payment API', slug: 'payment-api' }] },
          },
        };
      }
      if (url.startsWith('/incidents')) {
        return {
          data: {
            data: {
              incidents: [
                {
                  _id: 'inc-1',
                  incidentKey: 'INC-0010',
                  title: url.includes('severity=critical') ? 'Critical DB Stall' : 'General Latency',
                  severity: 'critical',
                  status: 'open',
                  environment: 'production',
                  alertCount: 2,
                  openedAt: '2026-12-30T11:00:00.000Z',
                  service: { _id: 'svc-1', name: 'Payment API' },
                  correlation: null,
                  assignee: null,
                },
              ],
            },
            meta: { page: 1, limit: 20, total: 1, totalPages: 1, hasNextPage: false, hasPrevPage: false },
          },
        };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    renderWithProviders(<IncidentsPage />, { route: '/incidents', path: '/incidents' });

    expect(await screen.findByText('General Latency')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/filter by status/i), {
      target: { value: 'active' },
    });
    fireEvent.change(screen.getByLabelText(/filter by severity/i), {
      target: { value: 'critical' },
    });
    fireEvent.change(screen.getByPlaceholderText(/search key, title, or fingerprint/i), {
      target: { value: 'DB' },
    });

    expect(await screen.findByText('Critical DB Stall')).toBeInTheDocument();

    await waitFor(() => {
      const incidentCalls = api.get.mock.calls.map(([u]) => u).filter((u) => u.startsWith('/incidents'));
      const latest = incidentCalls[incidentCalls.length - 1];
      expect(latest).toContain('status=active');
      expect(latest).toContain('severity=critical');
      expect(latest).toContain('search=DB');
    });
  });
});
