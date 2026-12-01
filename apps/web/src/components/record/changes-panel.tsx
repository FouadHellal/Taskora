import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, History } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, fmtDateTime, fmtStamp } from '@/lib/utils';
import { Badge } from '../ui/misc';
import { Tooltip } from '../ui/overlays';

export interface ChangeRow {
  id: number;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  changedAt: string;
  source: string;
  changedById: number | null;
  changedByName: string | null;
}

const LABELS: Record<string, string> = {
  _created: 'Record created',
  title: 'Title',
  description: 'Description',
  resolution: 'Resolution',
  statusId: 'Status',
  priorityId: 'Priority',
  queueId: 'Queue',
  assignedUserId: 'Primary resource',
  primaryResourceRoleId: 'Primary resource role',
  contactId: 'Contact',
  companyId: 'Company',
  locationId: 'Location',
  configurationItemId: 'Primary CI',
  ticketTypeId: 'Ticket type',
  issueTypeId: 'Issue type',
  subIssueTypeId: 'Sub-issue type',
  sourceId: 'Source',
  slaId: 'SLA',
  contractId: 'Contract',
  projectId: 'Project',
  workTypeId: 'Work type',
  serviceId: 'Service',
  dueAt: 'Due date',
  estimatedHours: 'Estimated hours',
  tags: 'Tags',
  customFields: 'Custom fields',
  externalTicketId: 'External ticket ID',
  documentationUrl: 'Documentation link',
  folderUrl: 'Ticket folder link',
  resolutionPlanAt: 'Resolution plan given',
  snoozedUntil: 'Snoozed until',
  additionalContacts: 'Additional contacts',
  additionalCis: 'Additional CIs',
  secondaryResources: 'Secondary resources',
  ciTypeId: 'CI type',
  itglueUrl: 'IT Glue link',
  itglueOrgUrl: 'IT Glue link',
  alertCompanyDetail: 'Company alert',
  alertTicketDetail: 'Ticket alert',
  alertContactDetail: 'Contact alert',
};

/** "accountManagerId" → "Account manager" for fields without a label above. */
export function fieldLabel(field: string) {
  if (LABELS[field]) return LABELS[field];
  const words = field.replace(/Id$/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const SOURCE_LABEL: Record<string, string> = { user: 'User', automation: 'Automation', portal: 'Client portal', email: 'E-mail', import: 'Import', api: 'API', integration: 'Integration' };

/** ISO timestamps are shown as dates; long texts are shortened (full text in a tooltip). */
function Value({ v }: { v: string | null }) {
  if (v === null || v === '') return <span className="text-subtle">empty</span>;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return <span>{fmtDateTime(v)}</span>;
  if (v.length <= 80) return <span className="break-words">{v}</span>;
  return (
    <Tooltip content={<span className="block max-w-sm whitespace-pre-wrap">{v.slice(0, 1200)}</span>}>
      <span className="break-words">{v.slice(0, 80)}…</span>
    </Tooltip>
  );
}

/**
 * Field-level change history of a record (tickets, companies, contacts, CIs):
 * when, who, from where, and the old → new value, newest first.
 */
export function ChangesPanel({ path, queryKey }: { path: string; queryKey: unknown[] }) {
  const q = useQuery({ queryKey, queryFn: () => api.get<{ data: ChangeRow[] }>(path) });
  const [field, setField] = useState('');
  if (q.isLoading) return <p className="py-6 text-center text-xs text-muted">Loading changes…</p>;
  if (q.isError) return <p className="py-6 text-center text-xs text-danger">Could not load the change history. Reload the page to try again.</p>;
  const rows = q.data?.data ?? [];
  if (!rows.length)
    return (
      <p className="py-8 text-center text-xs text-muted">
        <History className="mx-auto mb-2 size-5 text-subtle" />
        No changes recorded yet. Changes made from now on are listed here.
      </p>
    );
  const fields = [...new Set(rows.map((r) => r.field))].sort((a, b) => fieldLabel(a).localeCompare(fieldLabel(b)));
  const visible = field ? rows.filter((r) => r.field === field) : rows;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>
          {visible.length} change{visible.length === 1 ? '' : 's'}
        </span>
        <select
          aria-label="Filter by field"
          value={field}
          onChange={(e) => setField(e.target.value)}
          className="ml-auto h-8 rounded-[var(--radius)] border border-border bg-surface px-1.5 text-[13px] text-foreground"
        >
          <option value="">All fields</option>
          {fields.map((f) => (
            <option key={f} value={f}>
              {fieldLabel(f)}
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto rounded-[var(--radius)] border border-border scrollbar-thin">
        <table className="w-full min-w-[640px] text-[13px]">
          <thead>
            <tr className="border-b border-border bg-surface-2 text-left text-[11px] uppercase tracking-wide text-subtle">
              <th className="px-3 py-2 font-medium">When</th>
              <th className="px-3 py-2 font-medium">Field</th>
              <th className="px-3 py-2 font-medium">Change</th>
              <th className="px-3 py-2 font-medium">By</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visible.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">{fmtStamp(r.changedAt)}</td>
                <td className="whitespace-nowrap px-3 py-2 font-medium">{fieldLabel(r.field)}</td>
                <td className="px-3 py-2">
                  {r.field === '_created' ? (
                    <Value v={r.newValue} />
                  ) : (
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className={cn(r.oldValue && 'text-muted line-through decoration-subtle')}>
                        <Value v={r.oldValue} />
                      </span>
                      <ArrowRight className="size-3 shrink-0 text-subtle" aria-label="changed to" />
                      <Value v={r.newValue} />
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2">
                  <div>{r.changedByName ?? (r.source === 'user' ? 'Unknown user' : SOURCE_LABEL[r.source] ?? r.source)}</div>
                  {r.source !== 'user' && <Badge className="mt-0.5">{SOURCE_LABEL[r.source] ?? r.source}</Badge>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
