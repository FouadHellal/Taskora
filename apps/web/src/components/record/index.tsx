/**
 * Autotask-style record building blocks (docs/autotask-parity-plan.md): one layout for every
 * record page — brand title bar → toolbar → alert banners → left column of collapsible field
 * groups (Details / Insights) + main column → tabs with counts — and the small pieces used
 * inside it (fields, pills, copy buttons, timestamps, entity links, empty/loading states).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, ChevronDown, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { translate as t } from '@/lib/i18n';
import { cn, fmtAge, fmtStamp } from '@/lib/utils';
import { Tooltip } from '@/components/ui/overlays';

/* ------------------------------------------------------------- primitives */

/** Copies a value (ID, number, serial, title) with a small icon button. */
export function CopyButton({ value, label, className }: { value: string | number | null | undefined; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  if (value === null || value === undefined || value === '') return null;
  const text = String(value);
  return (
    <button
      type="button"
      aria-label={t('Copy {what}', { what: label ?? text })}
      title={t('Copy')}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          toast.success(t('Copied'));
          setTimeout(() => setDone(false), 1200);
        });
      }}
      className={cn('inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm text-subtle hover:bg-surface-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring', className)}
    >
      {done ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
    </button>
  );
}

/** Value with a copy button, e.g. a ticket number or serial. */
export function Copyable({ value, mono, className }: { value: string | number | null | undefined; mono?: boolean; className?: string }) {
  if (value === null || value === undefined || value === '') return <span className="text-subtle">—</span>;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1', className)}>
      <span className={cn('truncate', mono && 'font-mono text-[12px]')}>{value}</span>
      <CopyButton value={value} />
    </span>
  );
}

/** "27/11/2026 11:18 AM (4d 3h ago)"; refreshes every minute. */
export function RelativeTime({ value, compact, className }: { value: string | Date | null | undefined; compact?: boolean; className?: string }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 60_000);
    return () => clearInterval(id);
  }, []);
  if (!value) return <span className={cn('text-subtle', className)}>—</span>;
  const full = fmtStamp(value);
  return (
    <time dateTime={new Date(value).toISOString()} title={full} className={cn('whitespace-nowrap tabular-nums', className)}>
      {compact ? fmtAge(value) : full}
    </time>
  );
}

/** Small grey label above a semibold value; the label stays visible when the value is empty. */
export function Field({ label, children, className, wide }: { label: string; children?: ReactNode; className?: string; wide?: boolean }) {
  const empty = children === null || children === undefined || children === '' || children === false;
  return (
    <div className={cn('min-w-0', wide && 'col-span-full', className)}>
      <div className="text-[11px] leading-4 text-muted">{t(label)}</div>
      <div className="min-w-0 break-words text-[13px] font-semibold leading-5 text-foreground">{empty ? <span className="font-normal text-subtle">—</span> : children}</div>
    </div>
  );
}

const groupKey = (id: string) => `taskora.group.${id}`;

/** Collapsible group of fields; open/closed state is remembered per browser. */
export function FieldGroup({ id, title, children, actions, defaultOpen = true, count }: { id: string; title: string; children: ReactNode; actions?: ReactNode; defaultOpen?: boolean; count?: number | null }) {
  const [open, setOpen] = useState(() => {
    try {
      const v = localStorage.getItem(groupKey(id));
      return v === null ? defaultOpen : v === '1';
    } catch {
      return defaultOpen;
    }
  });
  const toggle = () => {
    setOpen((o) => {
      try {
        localStorage.setItem(groupKey(id), o ? '0' : '1');
      } catch {
        /* private mode */
      }
      return !o;
    });
  };
  return (
    <section className="border-b border-border last:border-b-0">
      <div className="flex items-center gap-1 px-3 py-2">
        <button type="button" onClick={toggle} aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left text-[12px] font-semibold uppercase tracking-wide text-muted hover:text-foreground">
          <ChevronDown className={cn('size-3.5 shrink-0 transition-transform', !open && '-rotate-90')} />
          <span className="truncate">{t(title)}</span>
          {count !== undefined && count !== null && <span className="font-normal normal-case tracking-normal text-subtle">({count})</span>}
        </button>
        {actions}
      </div>
      {open && <div className="space-y-2.5 px-3 pb-3">{children}</div>}
    </section>
  );
}

/* ------------------------------------------------------------------ pills */

export function Pill({ label, color, icon, className }: { label: string; color?: string | null; icon?: ReactNode; className?: string }) {
  const c = color || '#64748b';
  return (
    <span
      className={cn('inline-flex h-5 max-w-full items-center gap-1 rounded-sm border px-1.5 text-[11px] font-semibold leading-none', className)}
      style={{ color: c, backgroundColor: `${c}14`, borderColor: `${c}40` }}
    >
      {icon}
      <span className="truncate">{label}</span>
    </span>
  );
}

/** Status pill from the status lookup (colour + order). */
export function StatusPill({ name, color }: { name: string | null | undefined; color?: string | null }) {
  if (!name) return <span className="text-subtle">—</span>;
  return <Pill label={name} color={color} icon={<span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color || '#64748b' }} />} />;
}

/** Priority pill, numbered from the level: "1. Critical", "3. Normal". */
export function PriorityPill({ name, level, color }: { name: string | null | undefined; level?: number | null; color?: string | null }) {
  if (!name) return <span className="text-subtle">—</span>;
  const label = level && !/^\d+\./.test(name) ? `${level}. ${name}` : name;
  const bars = Math.max(1, Math.min(4, 5 - (level ?? 3)));
  return (
    <Pill
      label={label}
      color={color}
      icon={
        <span className="inline-flex items-end gap-px" aria-hidden>
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className="w-[2px] rounded-[1px]" style={{ height: 3 + i * 2, backgroundColor: i <= bars ? color || '#64748b' : `${color || '#64748b'}40` }} />
          ))}
        </span>
      }
    />
  );
}

/* ------------------------------------------------------------------ links */

export type EntityKind = 'ticket' | 'company' | 'contact' | 'ci' | 'contract' | 'project' | 'user' | 'kb' | 'invoice';
const ENTITY_PATH: Record<EntityKind, (id: string | number) => string | null> = {
  ticket: (id) => `/tickets/${id}`,
  company: (id) => `/companies/${id}`,
  contact: (id) => `/contacts/${id}`,
  ci: (id) => `/assets/${id}`,
  contract: (id) => `/contracts/${id}`,
  project: (id) => `/projects/${id}`,
  kb: (id) => `/kb/${id}`,
  invoice: (id) => `/invoices/${id}`,
  user: () => null,
};

/** Link to any record; plain text when the record has no page (or no id). */
export function EntityLink({ kind, id, children, className }: { kind: EntityKind; id: string | number | null | undefined; children: ReactNode; className?: string }) {
  const href = id !== null && id !== undefined && id !== '' ? ENTITY_PATH[kind](id) : null;
  if (!href) return <span className={className}>{children}</span>;
  return (
    <Link to={href} className={cn('text-primary hover:underline', className)}>
      {children}
    </Link>
  );
}

/* --------------------------------------------------------------- banners */

/** Pale-yellow ⚠ banner (company / contact alerts). */
export function AlertBanner({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div role="note" className="flex items-start gap-2 border-b border-alert-border bg-alert-bg px-4 py-2 text-[13px] text-alert-fg">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 whitespace-pre-wrap">
        {title && <span className="mr-1 font-semibold">{t(title)}:</span>}
        {children}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- layout */

/** Brand-blue bar: "Ticket – T20260101.0001 – Printer offline (Les Aures)". */
export function RecordTitleBar({ kind, number, title, context, actions }: { kind: string; number?: string | null; title: string; context?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex min-h-10 items-center gap-3 bg-brand px-4 py-2 text-brand-fg">
      <h1 className="min-w-0 flex-1 text-[15px] font-semibold leading-5">
        <span className="opacity-80">{t(kind)}</span>
        {number && (
          <>
            <span className="mx-1.5 opacity-60">–</span>
            <span className="font-mono">{number}</span>
          </>
        )}
        <span className="mx-1.5 opacity-60">–</span>
        <span className="break-words">{title}</span>
        {context && <span className="ml-1.5 font-normal opacity-85">({context})</span>}
      </h1>
      {actions}
    </div>
  );
}

/** White toolbar under the title bar: Edit, primary action, Forward, Tools ▾ | LiveLinks ▾, Print view. */
export function RecordToolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1 border-b border-border bg-surface px-3 py-1.5 print:hidden">{children}</div>;
}
export function ToolbarDivider() {
  return <span className="mx-1 h-5 w-px bg-border" aria-hidden />;
}

/** Thin vertical rail of quick-add icon buttons (time entry, note, attachment, service call, to-do). */
export function QuickAddRail({ items }: { items: { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean }[] }) {
  return (
    <nav aria-label={t('Quick add')} className="hidden w-10 shrink-0 flex-col items-center gap-1 border-r border-border bg-surface py-2 lg:flex print:hidden">
      {items.map((i) => (
        <Tooltip key={i.label} content={t(i.label)}>
          <button
            type="button"
            aria-label={t(i.label)}
            disabled={i.disabled}
            onClick={i.onClick}
            className="flex size-8 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4"
          >
            {i.icon}
          </button>
        </Tooltip>
      ))}
    </nav>
  );
}

/**
 * The single record layout. Left column (~300px) of field groups with Details / Insights
 * switch; right fluid column. On phones the left column stacks above the main column.
 */
export function RecordLayout({
  titleBar,
  toolbar,
  alerts,
  rail,
  details,
  insights,
  children,
}: {
  titleBar: ReactNode;
  toolbar?: ReactNode;
  alerts?: ReactNode;
  rail?: ReactNode;
  details: ReactNode;
  insights?: ReactNode;
  children: ReactNode;
}) {
  const [side, setSide] = useState<'details' | 'insights'>('details');
  return (
    <div className="min-w-0">
      {titleBar}
      {toolbar}
      {alerts}
      <div className="flex min-w-0">
        {rail}
        <div className="grid min-w-0 flex-1 gap-3 p-3 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="min-w-0 self-start rounded-md border border-border bg-surface">
            {insights ? (
              <div role="tablist" className="flex border-b border-border text-[12px] font-semibold">
                {(['details', 'insights'] as const).map((k) => (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={side === k}
                    onClick={() => setSide(k)}
                    className={cn('flex-1 cursor-pointer border-b-2 px-3 py-2', side === k ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-foreground')}
                  >
                    {t(k === 'details' ? 'Details' : 'Insights')}
                  </button>
                ))}
              </div>
            ) : null}
            {side === 'details' || !insights ? details : insights}
          </aside>
          <main className="min-w-0 space-y-3">{children}</main>
        </div>
      </div>
    </div>
  );
}

/** White card with a 1px border used for the main-column panels. */
export function Panel({ title, actions, children, collapsible, id, className, bodyClassName }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; collapsible?: boolean; id?: string; className?: string; bodyClassName?: string }) {
  const [open, setOpen] = useState(() => {
    if (!collapsible || !id) return true;
    try {
      return localStorage.getItem(groupKey(`panel.${id}`)) !== '0';
    } catch {
      return true;
    }
  });
  return (
    <section className={cn('rounded-md border border-border bg-surface', className)}>
      {title && (
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          {collapsible ? (
            <button
              type="button"
              aria-expanded={open}
              onClick={() =>
                setOpen((o) => {
                  try {
                    if (id) localStorage.setItem(groupKey(`panel.${id}`), o ? '0' : '1');
                  } catch {
                    /* ignore */
                  }
                  return !o;
                })
              }
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left text-[13px] font-semibold"
            >
              <ChevronDown className={cn('size-3.5 shrink-0 text-muted transition-transform', !open && '-rotate-90')} />
              {title}
            </button>
          ) : (
            <div className="min-w-0 flex-1 text-[13px] font-semibold">{title}</div>
          )}
          {actions}
        </div>
      )}
      {open && <div className={cn('p-3', bodyClassName)}>{children}</div>}
    </section>
  );
}

/* --------------------------------------------------------- loading / empty */

export function SkeletonLines({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-2', className)} aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-3.5 animate-pulse rounded-sm bg-surface-2" style={{ width: `${90 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

export function SkeletonRows({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-border" aria-busy="true">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-3 px-3 py-2.5">
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="h-3.5 flex-1 animate-pulse rounded-sm bg-surface-2" />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Empty list state: one short sentence and an optional action. */
export function EmptyList({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-[13px] text-muted">
      <span>{t(text)}</span>
      {action}
    </div>
  );
}
