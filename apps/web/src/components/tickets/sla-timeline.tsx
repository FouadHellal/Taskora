import { Check, Clock, Pause } from 'lucide-react';
import { formatMinutes } from '@taskora/shared';
import { cn, fmtStamp } from '@/lib/utils';
import { SlaBadge, type SlaState } from '../badges';
import type { TicketDetail } from './ticket-types';

type Step = { label: string; due: string | null; done: string | null; state: SlaState };

/** State of the resolution-plan target (the server computes the other two). */
export function planState(due: string | null, done: string | null, paused: boolean, now = Date.now()): SlaState {
  if (!due) return done ? 'met' : 'none';
  const dueMs = new Date(due).getTime();
  if (done) return new Date(done).getTime() <= dueMs ? 'met' : 'met_late';
  if (paused) return 'paused';
  if (dueMs < now) return 'breached';
  return dueMs - now <= 60 * 60_000 ? 'at_risk' : 'pending';
}

const DOT: Record<SlaState, string> = {
  none: 'border-border bg-surface text-subtle',
  pending: 'border-border-strong bg-surface text-muted',
  at_risk: 'border-warning bg-warning-soft text-warning',
  breached: 'border-danger bg-danger-soft text-danger',
  met: 'border-success bg-success-soft text-success',
  met_late: 'border-warning bg-warning-soft text-warning',
  paused: 'border-info bg-info-soft text-info',
};

/**
 * SLA timeline: ticket created → first response → resolution plan → resolution,
 * each with its due date and when it was done (absolute date + age).
 */
export function SlaTimeline({ t }: { t: TicketDetail }) {
  const paused = !!t.slaPausedAt;
  const steps: Step[] = [
    { label: 'First response', due: t.firstResponseDueAt, done: t.firstResponseAt, state: t.sla.firstResponse },
    { label: 'Resolution plan', due: t.resolutionPlanDueAt, done: t.resolutionPlanAt, state: planState(t.resolutionPlanDueAt, t.resolutionPlanAt, paused) },
    { label: 'Resolution', due: t.resolutionDueAt, done: t.resolvedAt, state: t.sla.resolution },
  ];
  const shown = steps.filter((s) => s.due || s.done || s.label !== 'Resolution plan');
  return (
    <div className="text-[12px]">
      <ol className="relative space-y-2.5 before:absolute before:bottom-2 before:left-[9px] before:top-2 before:w-px before:bg-border">
        <li className="relative flex gap-2.5 pl-0">
          <span className="relative z-10 flex size-5 shrink-0 items-center justify-center rounded-full border border-success bg-success-soft text-success">
            <Check className="size-3" />
          </span>
          <div className="min-w-0">
            <div className="font-medium">Created</div>
            <div className="text-[11px] text-muted">{fmtStamp(t.createdAt)}</div>
          </div>
        </li>
        {shown.map((s) => (
          <li key={s.label} className="relative flex gap-2.5">
            <span className={cn('relative z-10 flex size-5 shrink-0 items-center justify-center rounded-full border', DOT[s.state])}>
              {s.done ? <Check className="size-3" /> : s.state === 'paused' ? <Pause className="size-3" /> : <Clock className="size-3" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-medium">{s.label}</span>
                {s.state !== 'none' && <SlaBadge state={s.state} />}
              </div>
              {s.due ? <div className="text-[11px] text-muted">Due {fmtStamp(s.due)}</div> : <div className="text-[11px] text-subtle">No target</div>}
              {s.done && <div className="text-[11px] text-muted">Done {fmtStamp(s.done)}</div>}
            </div>
          </li>
        ))}
      </ol>
      {(paused || t.slaPausedMinutes > 0) && (
        <p className="mt-2 flex items-center gap-1 text-[11px] text-info">
          <Pause className="size-3" />
          {paused ? `Clock paused since ${fmtStamp(t.slaPausedAt)}` : null}
          {paused && t.slaPausedMinutes > 0 ? ' · ' : null}
          {t.slaPausedMinutes > 0 ? `paused ${formatMinutes(t.slaPausedMinutes)} in total (business time)` : null}
        </p>
      )}
    </div>
  );
}
