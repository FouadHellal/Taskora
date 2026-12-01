import { useNavigate } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { BrushCleaning } from 'lucide-react';
import { api, type Paginated } from '@/lib/api';
import { Card, CardBody, CardHeader, Stat } from '../ui/misc';

const CHECKS = [
  { key: 'stale', label: 'No activity for 7 days', filters: { staleDays: 7 }, hint: 'Open tickets nobody touched in a week' },
  { key: 'noIssue', label: 'Without issue type', filters: { issueTypeId: 'none' }, hint: 'Needed for reporting' },
  { key: 'unassigned', label: 'Unassigned', filters: { assignedUserId: 'none' }, hint: 'No primary resource' },
  { key: 'snoozed', label: 'Snoozed', filters: { snoozed: 'only' }, hint: 'Hidden from queues until their date' },
] as const;

/** Service desk hygiene: counts of open tickets that need tidying, each opening the filtered list. */
export function HygieneCard() {
  const navigate = useNavigate();
  const counts = useQueries({
    queries: CHECKS.map((c) => ({
      queryKey: ['tickets', 'hygiene', c.key],
      queryFn: () => api.get<Paginated<unknown>>('/tickets', { ...c.filters, statusCategory: 'open', pageSize: 1 }).then((r) => r.total),
      refetchInterval: 120_000,
    })),
  });
  return (
    <Card>
      <CardHeader title="Service desk hygiene" description="Open tickets that need tidying. Click a number to see them." actions={<BrushCleaning className="size-4 text-muted" />} />
      <CardBody>
        <div className="grid grid-cols-2 gap-2">
          {CHECKS.map((c, i) => {
            const n = counts[i]?.data;
            const query = new URLSearchParams({ statusCategory: 'open', ...Object.fromEntries(Object.entries(c.filters).map(([k, v]) => [k, String(v)])) });
            return (
              <Stat
                key={c.key}
                label={c.label}
                value={n ?? '·'}
                tone={n && c.key !== 'snoozed' ? 'warning' : undefined}
                hint={c.hint}
                onClick={() => navigate(`/tickets?${query.toString()}`)}
              />
            );
          })}
        </div>
      </CardBody>
    </Card>
  );
}
