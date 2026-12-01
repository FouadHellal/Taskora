import { useMemo, useState, type DragEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { toast } from 'sonner';
import { formatMinutes } from '@taskora/shared';
import { api, ApiError, type Paginated } from '@/lib/api';
import { useLookups } from '@/lib/lookups';
import { cn, fmtAge } from '@/lib/utils';
import { PriorityBadge } from '../badges';
import type { TicketRow } from '../workspace/tickets';

type BoardTicket = TicketRow & { minutesWorked?: number; estimatedHours?: number | null };

const DRAG_TYPE = 'application/x-taskora-ticket';

/**
 * Board view of open tickets: columns are statuses, lanes are resources
 * ("On deck" holds unassigned tickets). Column headers show the count and the
 * hours worked; lane headers show the estimated hours. Dragging a card to
 * another cell changes its status and/or primary resource.
 */
export function TicketBoard({
  tickets,
  queryKey,
  canWrite,
  onOpen,
}: {
  tickets: BoardTicket[];
  queryKey: unknown[];
  canWrite: boolean;
  onOpen: (id: number, e: React.MouseEvent) => void;
}) {
  const qc = useQueryClient();
  const L = useLookups().data;
  const [over, setOver] = useState<string | null>(null);
  const statuses = useMemo(
    () => (L?.statuses ?? []).filter((s) => s.category !== 'resolved' && s.category !== 'closed' && (s.isActive !== false || tickets.some((t) => t.statusId === s.id))),
    [L, tickets],
  );
  const lanes = useMemo(() => {
    const ids = [...new Set(tickets.map((t) => t.assignedUserId).filter((x): x is number => !!x))];
    const named = ids
      .map((id) => ({ id, name: tickets.find((t) => t.assignedUserId === id)?.assigneeName ?? `#${id}` }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return [{ id: null as number | null, name: 'On deck (unassigned)' }, ...named];
  }, [tickets]);

  const move = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Record<string, unknown> }) => api.patch(`/tickets/${id}`, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<Paginated<BoardTicket>>(queryKey);
      const lane = lanes.find((l) => l.id === patch.assignedUserId);
      const status = statuses.find((s) => s.id === patch.statusId);
      qc.setQueryData<Paginated<BoardTicket>>(queryKey, (d) =>
        d
          ? {
              ...d,
              data: d.data.map((t) =>
                t.id === id
                  ? {
                      ...t,
                      ...('assignedUserId' in patch ? { assignedUserId: patch.assignedUserId as number | null, assigneeName: lane?.id ? lane.name : null } : {}),
                      ...(status ? { statusId: status.id, statusName: status.name, statusColor: status.color } : {}),
                    }
                  : t,
              ),
            }
          : d,
      );
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev);
      toast.error(e instanceof ApiError ? e.message : 'Could not move the ticket');
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['tickets'] });
    },
  });

  const drop = (e: DragEvent, laneId: number | null, statusId: number) => {
    e.preventDefault();
    setOver(null);
    const id = Number(e.dataTransfer.getData(DRAG_TYPE));
    const t = tickets.find((x) => x.id === id);
    if (!t) return;
    const patch: Record<string, unknown> = {};
    if (t.statusId !== statusId) patch.statusId = statusId;
    if ((t.assignedUserId ?? null) !== laneId) patch.assignedUserId = laneId;
    if (Object.keys(patch).length) move.mutate({ id, patch });
  };

  if (!tickets.length)
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center text-sm text-muted">
        <Inbox className="mb-2 size-6 text-subtle" />
        No open tickets match this view.
      </div>
    );

  const worked = (statusId: number) => tickets.filter((t) => t.statusId === statusId).reduce((n, t) => n + (t.minutesWorked ?? 0), 0);
  const estimate = (laneId: number | null) => tickets.filter((t) => (t.assignedUserId ?? null) === laneId).reduce((n, t) => n + Number(t.estimatedHours ?? 0), 0);
  const cols = `minmax(150px,170px) repeat(${statuses.length}, minmax(220px, 1fr))`;

  return (
    <div className="h-full overflow-auto scrollbar-thin" role="region" aria-label="Ticket board">
      <div className="grid min-w-max gap-px bg-border" style={{ gridTemplateColumns: cols }}>
        <div className="sticky left-0 top-0 z-20 bg-surface-2 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-subtle">Resource</div>
        {statuses.map((s) => {
          const n = tickets.filter((t) => t.statusId === s.id).length;
          return (
            <div key={s.id} className="sticky top-0 z-10 bg-surface-2 px-3 py-2">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden />
                {s.name}
                <span className="ml-auto rounded bg-surface px-1.5 text-[11px] tabular-nums text-muted">{n}</span>
              </div>
              <div className="text-[11px] text-muted">{formatMinutes(worked(s.id))} worked</div>
            </div>
          );
        })}
        {lanes.map((lane) => {
          const laneTickets = tickets.filter((t) => (t.assignedUserId ?? null) === lane.id);
          return (
            <Lane key={lane.id ?? 'deck'}>
              <div className={cn('sticky left-0 z-10 px-3 py-2', lane.id ? 'bg-surface' : 'bg-alert-bg')}>
                <div className="text-[12px] font-semibold">{lane.name}</div>
                <div className="text-[11px] text-muted">
                  {laneTickets.length} ticket{laneTickets.length === 1 ? '' : 's'} · {estimate(lane.id).toFixed(1)} h estimated
                </div>
              </div>
              {statuses.map((s) => {
                const key = `${lane.id ?? 'deck'}:${s.id}`;
                const cell = laneTickets.filter((t) => t.statusId === s.id);
                return (
                  <div
                    key={key}
                    className={cn('min-h-20 space-y-1.5 bg-surface p-1.5', over === key && 'bg-primary-soft')}
                    onDragOver={(e) => {
                      if (!canWrite || !e.dataTransfer.types.includes(DRAG_TYPE)) return;
                      e.preventDefault();
                      setOver(key);
                    }}
                    onDragLeave={() => setOver((o) => (o === key ? null : o))}
                    onDrop={(e) => canWrite && drop(e, lane.id, s.id)}
                  >
                    {cell.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        draggable={canWrite}
                        onDragStart={(e) => {
                          e.dataTransfer.setData(DRAG_TYPE, String(t.id));
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onClick={(e) => onOpen(t.id, e)}
                        className={cn(
                          'block w-full cursor-pointer rounded-[var(--radius)] border border-border bg-surface p-2 text-left text-[12px] hover:border-primary',
                          t.sla?.overall === 'breached' && 'border-l-[3px] border-l-danger',
                        )}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] text-muted">{t.ticketNumber}</span>
                          <span className="ml-auto">
                            <PriorityBadge name={t.priorityName} color={t.priorityColor} level={t.priorityLevel} />
                          </span>
                        </div>
                        <div className="mt-1 line-clamp-2 font-medium">{t.title}</div>
                        <div className="mt-1 flex items-center gap-1 text-[11px] text-muted">
                          <span className="truncate">{t.companyName}</span>
                          <span className="ml-auto shrink-0">{fmtAge(t.createdAt)}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                );
              })}
            </Lane>
          );
        })}
      </div>
    </div>
  );
}

/** A lane is a row of grid cells; `contents` keeps them in the parent grid. */
function Lane({ children }: { children: React.ReactNode }) {
  return <div className="contents">{children}</div>;
}
