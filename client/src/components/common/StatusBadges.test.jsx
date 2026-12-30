import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  CorrelationBadge,
  IncidentStatusBadge,
  SeverityBadge,
} from './StatusBadges';

describe('StatusBadges', () => {
  it('renders severity and incident status labels accurately', () => {
    render(
      <div>
        <SeverityBadge severity="critical" />
        <IncidentStatusBadge status="investigating" />
      </div>
    );
    expect(screen.getByText('Critical')).toBeInTheDocument();
    expect(screen.getByText('Investigating')).toBeInTheDocument();
  });

  it('labels deployment correlation as a possible match, never root cause', () => {
    const { rerender } = render(<CorrelationBadge correlation={null} />);
    expect(screen.getByText('No recent match')).toBeInTheDocument();

    rerender(
      <CorrelationBadge
        correlation={{
          deployment: 'dep-1',
          deltaMinutes: 6,
          reason: 'Time proximity heuristic',
        }}
      />
    );
    expect(screen.getByText(/Possible match \(6m\)/i)).toBeInTheDocument();
  });
});

