import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Receipt, Clock, Eye, EyeOff, FileText, GitBranch, Globe, Link2, Lock, Mail, MailOpen, Paperclip, Pencil, Plus, Sparkles, Trash2, UserCheck, Workflow } from 'lucide-react';
import { toast } from 'sonner';
import { formatMinutes } from '@taskora/shared';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { cn, fmtDateTime, fmtStamp, fmtTime } from '@/lib/utils';
import { Avatar, Badge } from '../ui/misc';
import { Button } from '../ui/button';
import { ConfirmDialog, Tooltip } from '../ui/overlays';
import type { TimelineItem } from './ticket-types';
import { NoteBody } from './note-body';
import { ImageTextarea } from './image-paste';

const FIELD_LABELS: Record<string, string> = {
  title: 'title',
  priorityId: 'priority',
  queueId: 'queue',
  contactId: 'contact',
  configurationItemId: 'primary CI',
  ticketTypeId: 'ticket type',
  issueTypeId: 'issue type',
  subIssueTypeId: 'sub-issue type',
  sourceId: 'source',
  slaId: 'SLA',
  contractId: 'contract',
  dueAt: 'due date',
  estimatedHours: 'estimated hours',
  resolution: 'resolution',
  tags: 'tags',
  description: 'description',
  customFields: 'custom fields',
  companyId: 'company',
  locationId: 'location',
  projectId: 'project',
};

export type TimelineFilter = 'all' | 'notes' | 'public' | 'history' | 'time' | 'email';

type NoteTimelineItem = Extract<TimelineItem, { kind: 'note' }>;

const isEmail = (i: TimelineItem) => i.kind === 'note' && (i.note.kind === 'email' || i.note.kind === 'email_out');

/** Which filter chips an item belongs to (used for the counts too). */
export function matchesFilter(i: TimelineItem, filter: TimelineFilter) {
  switch (filter) {
    case 'notes':
      return i.kind === 'note';
    case 'public':
      return i.kind === 'note' && i.note.visibility === 'public';
    case 'history':
      return i.kind === 'event' || i.kind === 'attachment';
    case 'time':
      return i.kind === 'time';
    case 'email':
      return isEmail(i);
    default:
      return true;
  }
}

function searchText(i: TimelineItem): string {
  if (i.kind === 'note') return `${i.userName ?? ''} ${i.contactName ?? ''} ${i.note.body} ${i.note.emailSubject ?? ''} ${i.note.emailFrom ?? ''}`;
  if (i.kind === 'time') return `${i.userName ?? ''} ${i.entry.description} ${i.entry.internalNotes ?? ''} ${i.entry.workTypeName ?? ''}`;
  if (i.kind === 'attachment') return `${i.userName ?? ''} ${i.file.fileName}`;
  return `${i.userName ?? ''} ${i.event.type} ${JSON.stringify(i.event.data)}`;
}

function describeEvent(type: string, d: Record<string, unknown>): { icon: typeof Clock; text: React.ReactNode } {
  switch (type) {
    case 'created':
      return { icon: Plus, text: d.automation ? 'created the ticket (automation)' : 'created the ticket' };
    case 'status_changed':
    case 'resolved':
      return {
        icon: ArrowRightLeft,
        text: (
          <>
            changed status from <b>{String(d.from)}</b> to <b>{String(d.to)}</b>
          </>
        ),
      };
    case 'reopened':
      return { icon: ArrowRightLeft, text: <>reopened the ticket</> };
    case 'assigned':
      return { icon: UserCheck, text: d.toLabel ? <>assigned the ticket to <b>{String(d.toLabel)}</b></> : <>unassigned the ticket</> };
    case 'field_changed': {
      const field = FIELD_LABELS[String(d.field)] ?? String(d.field);
      if (d.fromLabel !== undefined || d.toLabel !== undefined) {
        return { icon: Pencil, text: <>changed {field}{d.fromLabel ? <> from <b>{String(d.fromLabel)}</b></> : null} to <b>{String(d.toLabel ?? 'none')}</b></> };
      }
      if (d.field === 'tags') return { icon: Pencil, text: <>updated tags</> };
      if (d.field === 'problemTicketId') return { icon: GitBranch, text: d.to ? <>linked the ticket as an incident of a problem ticket</> : <>unlinked the ticket from its problem ticket</> };
      if (d.field === 'snoozedUntil') return { icon: Clock, text: d.to ? <>snoozed the ticket until <b>{fmtDateTime(String(d.to))}</b></> : <>woke the ticket up</> };
      if (d.field === 'dueAt') return { icon: Pencil, text: <>changed the due date{d.to ? <> to <b>{fmtDateTime(String(d.to))}</b></> : <> (cleared)</>}</> };
      if (typeof d.to === 'string' || typeof d.to === 'number') return { icon: Pencil, text: <>changed {field} to <b>{String(d.to).slice(0, 80)}</b></> };
      return { icon: Pencil, text: <>updated the {field}</> };
    }
    case 'links_changed': {
      const added = (d.added as string[] | undefined) ?? [];
      const removed = (d.removed as string[] | undefined) ?? [];
      const what = String(d.what ?? 'link');
      return {
        icon: Link2,
        text: (
          <>
            {added.length > 0 && (
              <>
                added {what}
                {added.length > 1 ? 's' : ''} <b>{added.join(', ')}</b>
              </>
            )}
            {added.length > 0 && removed.length > 0 && '; '}
            {removed.length > 0 && (
              <>
                removed {what}
                {removed.length > 1 ? 's' : ''} <b>{removed.join(', ')}</b>
              </>
            )}
          </>
        ),
      };
    }
    case 'charge_added':
      return { icon: Receipt, text: <>added the charge <b>{String(d.quantity)} × {String(d.description)}</b></> };
    case 'time_added':
      return { icon: Clock, text: <>logged {formatMinutes(Number(d.minutes))}</> };
    case 'attachment_added':
      return { icon: Paperclip, text: <>attached <b>{String(d.fileName)}</b></> };
    case 'relation_added':
      return { icon: GitBranch, text: <>linked a related ticket</> };
    case 'sla_breached':
      return { icon: Clock, text: <span className="text-danger">SLA {String(d.target).replace('_', ' ')} target breached</span> };
    case 'sla_warning':
      return { icon: Clock, text: <span className="text-warning">SLA {String(d.target).replace('_', ' ')} target at risk</span> };
    case 'email_sent':
      if (d.subject)
        return {
          icon: Mail,
          text: (
            <>
              sent an e-mail to <b>{([] as unknown[]).concat(d.to ?? []).join(', ')}</b>
              {(d.cc as string[] | undefined)?.length ? <> (cc {(d.cc as string[]).join(', ')})</> : null}
            </>
          ),
        };
      if (d.kind === 'created' && d.audience === 'staff') return { icon: Mail, text: <>alerted the IT team (<b>{String(d.to)}</b>) about the new ticket</> };
      if (d.kind === 'created') return { icon: Mail, text: <>sent the confirmation e-mail to <b>{String(d.to)}</b></> };
      if (d.kind === 'resolved') return { icon: Mail, text: <>told <b>{String(d.to)}</b> by e-mail that the ticket is resolved</> };
      if (d.kind === 'client_reply') return { icon: Mail, text: <>alerted the IT team about the client's reply</> };
      return { icon: Mail, text: <>e-mailed the note to <b>{String(d.to)}</b></> };
    case 'email_skipped':
      return { icon: Mail, text: <span className="text-warning">did not e-mail <b>{String(d.to)}</b>: {String(d.reason ?? 'skipped')}</span> };
    case 'workflow':
      return { icon: Workflow, text: <>workflow rule <b>{String(d.rule)}</b> ran: {(d.results as string[] | undefined)?.join(', ')}</> };
    default:
      return { icon: Sparkles, text: type.replace(/_/g, ' ') };
  }
}

const FILTERS: [TimelineFilter, string][] = [
  ['all', 'Everything'],
  ['notes', 'Notes'],
  ['public', 'Client-visible'],
  ['email', 'E-mails'],
  ['time', 'Time entries'],
  ['history', 'History'],
];

/** Filter chips (with counts), search and sort order for the activity feed. */
export function TimelineControls({
  items,
  filter,
  onFilter,
  query,
  onQuery,
  oldestFirst,
  onOldestFirst,
}: {
  items: TimelineItem[];
  filter: TimelineFilter;
  onFilter: (f: TimelineFilter) => void;
  query: string;
  onQuery: (q: string) => void;
  oldestFirst: boolean;
  onOldestFirst: (v: boolean) => void;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1">
      {FILTERS.map(([k, label]) => {
        const n = items.filter((i) => matchesFilter(i, k)).length;
        return (
          <Button key={k} size="sm" variant={filter === k ? 'subtle' : 'ghost'} aria-pressed={filter === k} onClick={() => onFilter(k)}>
            {label}
            <span className={cn('tabular-nums', filter === k ? 'text-foreground' : 'text-subtle')}>{n}</span>
          </Button>
        );
      })}
      <div className="ml-auto flex w-full items-center gap-1 sm:w-auto">
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search activity"
          aria-label="Search activity"
          className="h-8 min-w-0 flex-1 rounded-[var(--radius)] border border-border bg-surface px-2 text-[13px] outline-none focus:border-primary sm:w-48 sm:flex-none"
        />
        <select
          aria-label="Sort order"
          value={oldestFirst ? 'oldest' : 'newest'}
          onChange={(e) => onOldestFirst(e.target.value === 'oldest')}
          className="h-8 rounded-[var(--radius)] border border-border bg-surface px-1.5 text-[13px]"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>
    </div>
  );
}

export function Timeline({
  ticketId,
  items,
  filter,
  query = '',
  oldestFirst = false,
}: {
  ticketId: number;
  items: TimelineItem[];
  filter: TimelineFilter;
  query?: string;
  oldestFirst?: boolean;
}) {
  const q = query.trim().toLowerCase();
  let visible = items.filter((i) => matchesFilter(i, filter) && (!q || searchText(i).toLowerCase().includes(q)));
  if (oldestFirst) visible = [...visible].reverse();
  if (!visible.length) return <p className="py-8 text-center text-xs text-muted">{q ? 'Nothing matches your search.' : 'Nothing here yet.'}</p>;
  return (
    <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-px before:bg-border">
      {visible.map((item) => (
        <li key={item.id} className="relative pl-8">
          {item.kind === 'note' ? (
            <NoteItem ticketId={ticketId} item={item} />
          ) : item.kind === 'event' ? (
            <EventItem item={item} />
          ) : item.kind === 'time' ? (
            <TimeItem item={item} />
          ) : (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted">
              <span className="absolute left-0 flex size-6 items-center justify-center rounded-full border border-border bg-surface">
                <Paperclip className="size-3" />
              </span>
              <span className="font-medium text-foreground">{item.userName ?? 'System'}</span> attached
              <a href={`/api/v1/attachments/file/${item.file.id}`} className="inline-flex min-w-0 items-center gap-1 text-primary hover:underline">
                <FileText className="size-3 shrink-0" /> <span className="truncate">{item.file.fileName}</span>
              </a>
              <span className="ml-auto text-[11px] text-subtle">{fmtStamp(item.at)}</span>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Notes only, newest first (the timeline is already sorted that way). */
export function NotesList({ ticketId, items, visibility = 'all' }: { ticketId: number; items: TimelineItem[]; visibility?: 'all' | 'internal' | 'public' }) {
  const notes = items.filter((i): i is NoteTimelineItem => i.kind === 'note' && (visibility === 'all' || i.note.visibility === visibility));
  if (!notes.length) return <p className="py-8 text-center text-xs text-muted">No notes yet.</p>;
  return (
    <ol className="space-y-3">
      {notes.map((item) => (
        <li key={item.id} className="relative pl-8">
          <NoteItem ticketId={ticketId} item={item} />
        </li>
      ))}
    </ol>
  );
}

function Stamp({ at }: { at: string }) {
  return <span className="text-[11px] tabular-nums text-subtle">{fmtStamp(at)}</span>;
}

function EventItem({ item }: { item: Extract<TimelineItem, { kind: 'event' }> }) {
  const { icon: Icon, text } = describeEvent(item.event.type, item.event.data);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-0.5 text-[12px] text-muted">
      <span className="absolute left-0 flex size-6 items-center justify-center rounded-full border border-border bg-surface">
        <Icon className="size-3" />
      </span>
      <span className="min-w-0">
        <span className="font-medium text-foreground">{item.userName ?? 'System'}</span> {text}
      </span>
      <span className="ml-auto shrink-0">
        <Stamp at={item.at} />
      </span>
    </div>
  );
}

function TimeItem({ item }: { item: Extract<TimelineItem, { kind: 'time' }> }) {
  const e = item.entry;
  const end = e.endedAt ?? new Date(new Date(e.startedAt).getTime() + e.durationMinutes * 60_000).toISOString();
  return (
    <div className="text-[12px]">
      <span className="absolute left-0 top-1 flex size-6 items-center justify-center rounded-full border border-info/40 bg-info-soft text-info">
        <Clock className="size-3" />
      </span>
      <div className="min-w-0 rounded-[var(--radius)] border border-l-[3px] border-border border-l-info bg-surface">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border bg-surface-2/60 px-3 py-1.5">
          <span className="font-semibold text-info">Time entry</span>
          <span className="font-medium">{item.userName}</span>
          <span className="tabular-nums text-muted">
            {fmtTime(e.startedAt)} – {fmtTime(end)} ({(e.durationMinutes / 60).toFixed(2)} h)
          </span>
          {e.workTypeName && <Badge>{e.workTypeName}</Badge>}
          {e.contractCovered ? <Badge>Contract</Badge> : e.billable ? <Badge tone="success">Billable</Badge> : <Badge>Non-billable</Badge>}
          <span className="ml-auto">
            <Stamp at={item.at} />
          </span>
        </div>
        <div className="px-3 py-2">
          {e.description ? <NoteBody text={e.description} className="text-[13px]" /> : <p className="text-xs text-muted">No summary.</p>}
          {e.internalNotes && (
            <div className="mt-2 rounded border border-border bg-surface-2/50 px-2 py-1.5">
              <div className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-subtle">
                <Lock className="size-3" /> Internal notes
              </div>
              <NoteBody text={e.internalNotes} className="text-[12px]" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Type label and colour of a note, so internal, client-visible and client-written notes never look alike. */
function noteStyle(item: NoteTimelineItem) {
  const n = item.note;
  const fromClient = !!item.contactName || n.kind === 'portal' || (n.kind === 'email' && !item.userName);
  if (n.kind === 'insight') return { label: 'Automatic analysis', icon: Sparkles, bar: 'border-l-violet-500', text: 'text-violet-600 dark:text-violet-300', fromClient };
  if (fromClient && n.kind === 'email') return { label: 'E-mail from client', icon: MailOpen, bar: 'border-l-warning', text: 'text-warning', fromClient };
  if (fromClient) return { label: 'Client reply (portal)', icon: Globe, bar: 'border-l-warning', text: 'text-warning', fromClient };
  if (n.kind === 'email_out') return { label: 'E-mail sent', icon: Mail, bar: 'border-l-primary', text: 'text-primary', fromClient };
  if (n.visibility === 'public') return { label: 'Client-visible note', icon: Eye, bar: 'border-l-primary', text: 'text-primary', fromClient };
  if (n.kind === 'automation') return { label: 'System note', icon: Workflow, bar: 'border-l-border-strong', text: 'text-muted', fromClient };
  return { label: 'Internal note', icon: Lock, bar: 'border-l-border-strong', text: 'text-muted', fromClient };
}

function EmailHeader({ note }: { note: NoteTimelineItem['note'] }) {
  if (!note.emailFrom && !note.emailSubject && !note.emailTo?.length) return null;
  const row = (label: string, v: string | null | undefined) =>
    v ? (
      <div className="flex gap-2">
        <dt className="w-14 shrink-0 text-subtle">{label}</dt>
        <dd className="min-w-0 break-words">{v}</dd>
      </div>
    ) : null;
  return (
    <dl className="mb-2 space-y-0.5 rounded border border-border bg-surface-2/50 px-2 py-1.5 text-[12px]">
      {row('From', note.emailFrom)}
      {row('To', note.emailTo?.join(', '))}
      {row('Cc', note.emailCc?.join(', '))}
      {row('Subject', note.emailSubject)}
      {note.emlAttachmentId ? (
        <div className="pt-0.5">
          <a href={`/api/v1/attachments/file/${note.emlAttachmentId}`} className="inline-flex items-center gap-1 text-primary hover:underline">
            <FileText className="size-3" /> Original e-mail (.eml)
          </a>
        </div>
      ) : null}
    </dl>
  );
}

function NoteItem({ ticketId, item }: { ticketId: number; item: NoteTimelineItem }) {
  const me = useMe();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(item.note.body);
  const [busy, setBusy] = useState(false);
  const isPublic = item.note.visibility === 'public';
  const canEdit = item.note.userId === me.user.id;
  const save = useMutation({
    mutationFn: (patch: Record<string, unknown>) => api.patch(`/tickets/${ticketId}/notes/${item.note.id}`, patch),
    onSuccess: () => {
      setEditing(false);
      qc.invalidateQueries({ queryKey: ['timeline', ticketId] });
    },
    onError: () => toast.error('Could not update the note'),
  });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.delete(`/tickets/${ticketId}/notes/${item.note.id}`),
    onSuccess: () => {
      setConfirmDelete(false);
      qc.invalidateQueries({ queryKey: ['timeline', ticketId] });
    },
    onError: () => toast.error('Could not delete the note. Try again.'),
  });
  const style = noteStyle(item);
  const insight = item.note.kind === 'insight';
  const author = item.userName ?? item.contactName ?? (insight ? 'Taskora assistant' : style.fromClient ? 'Client' : 'Automation');
  const edited = item.note.updatedAt && new Date(item.note.updatedAt).getTime() - new Date(item.note.createdAt).getTime() > 60_000;
  // E-mails received from clients keep their own formatting; everything typed in Taskora is Markdown.
  const plain = item.note.kind === 'email' && style.fromClient;
  return (
    <div className="group">
      <span className="absolute left-0 top-1">
        {insight ? (
          <span className="flex size-6 items-center justify-center rounded-full bg-violet-500/15 text-violet-600 dark:text-violet-300">
            <Sparkles className="size-3.5" />
          </span>
        ) : (
          <Avatar name={author} />
        )}
      </span>
      <div className={cn('rounded-[var(--radius)] border border-l-[3px] border-border bg-surface', style.bar)}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border bg-surface-2/60 px-3 py-1.5 text-[12px]">
          <span className={cn('inline-flex items-center gap-1 font-semibold', style.text)}>
            <style.icon className="size-3.5" /> {style.label}
          </span>
          <span className="font-medium">{author}</span>
          {isPublic && !style.fromClient && item.note.kind !== 'email_out' && (
            <Tooltip content="The client can see this note in the portal">
              <span className="inline-flex items-center gap-0.5 text-[11px] text-primary">
                <Eye className="size-3" /> Client can see
              </span>
            </Tooltip>
          )}
          <Tooltip content={fmtDateTime(item.at)}>
            <span>
              <Stamp at={item.at} />
            </span>
          </Tooltip>
          {edited && <span className="text-[11px] text-subtle">(edited)</span>}
          {canEdit && !editing && (
            <span className="ml-auto flex gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              <Tooltip content="Edit note">
                <Button size="icon-sm" variant="ghost" onClick={() => setEditing(true)} aria-label="Edit note">
                  <Pencil />
                </Button>
              </Tooltip>
              <Tooltip content={isPublic ? 'Make internal' : 'Make client-visible'}>
                <Button size="icon-sm" variant="ghost" onClick={() => save.mutate({ visibility: isPublic ? 'internal' : 'public' })} aria-label={isPublic ? 'Make internal' : 'Make client-visible'}>
                  {isPublic ? <EyeOff /> : <Eye />}
                </Button>
              </Tooltip>
              <Tooltip content="Delete note">
                <Button size="icon-sm" variant="ghost" onClick={() => setConfirmDelete(true)} aria-label="Delete note">
                  <Trash2 />
                </Button>
              </Tooltip>
            </span>
          )}
        </div>
        <div className="px-3 py-2">
          {(item.note.kind === 'email' || item.note.kind === 'email_out') && <EmailHeader note={item.note} />}
          {editing ? (
            <div className="space-y-2">
              <ImageTextarea ticketId={ticketId} value={body} onValueChange={setBody} onBusyChange={setBusy} rows={5} autoFocus />
              <div className="flex gap-2">
                <Button size="sm" variant="primary" loading={save.isPending} disabled={busy || !body.trim()} onClick={() => save.mutate({ body })}>
                  Save note
                </Button>
                <Button size="sm" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <NoteBody text={item.note.body} plain={plain} className="text-[13px]" />
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete this ${style.label.toLowerCase()} by ${author}?`}
        description="The note is removed from the ticket for everyone. This cannot be undone."
        confirmLabel="Delete note"
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
