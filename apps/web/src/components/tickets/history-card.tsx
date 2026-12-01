import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fmtAge } from '@/lib/utils';
import { TicketLink } from '@/lib/open-ticket';
import { Card, CardBody, CardHeader } from '../ui/misc';
import type { TicketDetail } from './ticket-types';

interface Recent {
  total: number;
  rows: { id: number; ticketNumber: string; title: string; createdAt: string; statusName: string; statusColor: string; statusCategory: string }[];
}
type History = { ci: Recent | null; contact: Recent | null; company: Recent };

/** Autotask "Insights": the last 5 tickets of the same primary CI, contact and company. */
export function HistoryCard({ t }: { t: TicketDetail }) {
  const q = useQuery({ queryKey: ['ticket-history', t.id, t.configurationItemId, t.contactId], queryFn: () => api.get<History>(`/tickets/${t.id}/history`) });
  const block = (title: string, data: Recent | null | undefined, allLink: string) => {
    if (!data) return null;
    return (
      <section key={title} className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-subtle">
          {title}
          {data.total > 0 && (
            <Link to={allLink} className="font-medium normal-case tracking-normal text-primary hover:underline">
              All {data.total}
            </Link>
          )}
        </div>
        {data.rows.length === 0 ? (
          <p className="text-xs text-muted">No other tickets.</p>
        ) : (
          <ul className="space-y-1">
            {data.rows.map((r) => (
              <li key={r.id} className="flex items-start gap-1.5 text-[12px]">
                <span className="mt-1 size-2 shrink-0 rounded-full" style={{ background: r.statusColor }} title={r.statusName} aria-label={r.statusName} />
                <TicketLink ticketId={r.id} className="min-w-0 flex-1 hover:text-primary">
                  <span className="font-mono text-[11px] text-muted">{r.ticketNumber}</span> <span className={r.statusCategory === 'closed' || r.statusCategory === 'resolved' ? 'text-muted' : ''}>{r.title}</span>
                </TicketLink>
                <span className="shrink-0 text-[11px] text-subtle">{fmtAge(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };
  return (
    <Card>
      <CardHeader title="Recent tickets" />
      <CardBody className="space-y-3">
        {q.isLoading ? (
          <p className="text-xs text-muted">Loading…</p>
        ) : q.data ? (
          <>
            {block('Same primary CI', q.data.ci, `/tickets?configurationItemId=${t.configurationItemId}&statusCategory=all`)}
            {block('Same contact', q.data.contact, `/tickets?contactId=${t.contactId}&statusCategory=all`)}
            {block('Same company', q.data.company, `/tickets?companyId=${t.companyId}&statusCategory=all`)}
          </>
        ) : (
          <p className="text-xs text-muted">Could not load the ticket history.</p>
        )}
      </CardBody>
    </Card>
  );
}
