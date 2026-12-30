import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime, formatRelativeTime, getErrorMessage } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { NativeSelect } from '@/components/ui/input';
import { EmptyState, ErrorState, PageHeader, Pagination, SkeletonTable } from '@/components/common/PageFeedback';

export function ActivityPage() {
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['activity', entityType, page],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (entityType) params.set('entityType', entityType);
      const { data: res } = await api.get(`/analytics/activity?${params.toString()}`);
      return res;
    },
  });

  const items = data?.data?.activity || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Activity"
        description="Chronological record of service changes, deployments, alert deduplications, and incident actions."
        actions={
          <NativeSelect
            className="w-[180px]"
            aria-label="Filter by entity type"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All event types</option>
            <option value="incident">Incidents</option>
            <option value="deployment">Deployments</option>
            <option value="service">Services</option>
            <option value="user">Users</option>
          </NativeSelect>
        }
      />

      {isLoading ? (
        <SkeletonTable rows={6} columns={3} />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No audit events yet"
          description="Actions taken across services, deployments, and incidents will appear here."
        />
      ) : (
        <>
          <Card>
            <CardContent className="p-0 divide-y divide-border/70">
              {items.map((event) => (
                <div key={event._id} className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 p-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {event.action}
                      </Badge>
                      <span className="text-xs font-medium text-foreground">
                        {event.actor?.name || event.actorLabel || 'System'}
                      </span>
                    </div>
                    <p className="text-sm text-foreground/90">{event.message}</p>
                  </div>
                  <div className="text-right text-[11px] text-muted-foreground shrink-0">
                    <div>{formatRelativeTime(event.createdAt)}</div>
                    <div className="font-mono text-[10px]">{formatDateTime(event.createdAt)}</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
          <Pagination meta={data?.meta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}

