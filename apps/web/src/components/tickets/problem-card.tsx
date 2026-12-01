import { useState } from 'react';
import { GitMerge, Unlink } from 'lucide-react';
import { TicketLink } from '@/lib/open-ticket';
import { Button } from '../ui/button';
import { Card, CardBody, CardHeader } from '../ui/misc';
import { Dialog, Tooltip } from '../ui/overlays';
import { EntityPicker } from '../entity-picker';
import type { TicketDetail } from './ticket-types';

/**
 * Problem management: an incident shows its problem ticket; a problem lists its
 * incidents (from any company). Shown only when there is something to show.
 */
export function ProblemCard({ t, canWrite, onPatch }: { t: TicketDetail; canWrite: boolean; onPatch: (p: Record<string, unknown>) => void }) {
  if (!t.problem && !(t.incidents?.length > 0)) return null;
  return (
    <Card>
      <CardHeader title={t.problem ? 'Problem ticket' : `Incidents (${t.incidents.length})`} />
      <CardBody className="space-y-2 text-[12px]">
        {t.problem && (
          <div className="flex items-start gap-2">
            <span className="mt-1 size-2 shrink-0 rounded-full" style={{ background: t.problem.statusColor }} aria-label={t.problem.statusName} />
            <TicketLink ticketId={t.problem.id} className="min-w-0 flex-1 hover:text-primary">
              <span className="font-mono text-[11px] text-muted">{t.problem.ticketNumber}</span> {t.problem.title}
              <span className="block text-[11px] text-muted">{t.problem.statusName}</span>
            </TicketLink>
            {canWrite && (
              <Tooltip content="Unlink from the problem">
                <Button size="icon-sm" variant="ghost" aria-label="Unlink from the problem" onClick={() => onPatch({ problemTicketId: null })}>
                  <Unlink />
                </Button>
              </Tooltip>
            )}
          </div>
        )}
        {t.incidents?.length > 0 && (
          <ul className="space-y-1">
            {t.incidents.map((i) => (
              <li key={i.id} className="flex items-start gap-1.5">
                <span className="mt-1 size-2 shrink-0 rounded-full" style={{ background: i.statusColor }} aria-label={i.statusName} />
                <TicketLink ticketId={i.id} className="min-w-0 flex-1 hover:text-primary">
                  <span className="font-mono text-[11px] text-muted">{i.ticketNumber}</span> {i.title}
                  <span className="block text-[11px] text-muted">
                    {i.companyName} · {i.statusName}
                  </span>
                </TicketLink>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

/** Picks the problem ticket this ticket is an incident of. */
export function ProblemLinkDialog({ open, onOpenChange, ticketId, onLink, loading }: { open: boolean; onOpenChange: (o: boolean) => void; ticketId: number; onLink: (problemId: number) => void; loading?: boolean }) {
  const [target, setTarget] = useState<number | null>(null);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Link to a problem ticket"
      description="Use this when several tickets have the same root cause. The problem ticket lists all its incidents, from any company."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!target || target === ticketId} loading={loading} onClick={() => target && onLink(target)}>
            <GitMerge /> Link as incident
          </Button>
        </>
      }
    >
      <EntityPicker kind="ticket" value={target} onChange={setTarget} filter={{ statusCategory: 'all' }} placeholder="Find the problem ticket…" />
    </Dialog>
  );
}
