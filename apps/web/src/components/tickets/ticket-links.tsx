import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HardDrive, Mail, Phone, Plus, UserRound, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useLookups } from '@/lib/lookups';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';
import { Checkbox, Select } from '../ui/input';
import { Tooltip } from '../ui/overlays';
import { EntityPicker } from '../entity-picker';
import type { LinkedCi, LinkedContact, LinkedResource, TicketDetail, TicketLinks } from './ticket-types';

/** Saves one of the ticket link lists and refreshes the ticket (and its timeline). */
function useSaveLinks(ticketId: number, path: 'contacts' | 'cis' | 'resources') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api.put<TicketLinks>(`/tickets/${ticketId}/${path}`, body),
    onSuccess: (links) => {
      qc.setQueryData<TicketDetail>(['ticket', ticketId], (t) => (t ? { ...t, ...links } : t));
      qc.invalidateQueries({ queryKey: ['timeline', ticketId] });
      qc.invalidateQueries({ queryKey: ['ticket-changes', ticketId] });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not save the change'),
  });
}

const sectionLabel = 'text-[11px] font-semibold uppercase tracking-wide text-subtle';

function RemoveButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className="flex size-9 shrink-0 items-center justify-center rounded text-subtle sm:size-6 hover:bg-danger-soft hover:text-danger disabled:opacity-40"
      >
        <X className="size-3.5" />
      </button>
    </Tooltip>
  );
}

function AddRow({ label, children, onCancel }: { label: string; children: React.ReactNode; onCancel: () => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className="min-w-0 flex-1" aria-label={label}>
        {children}
      </div>
      <Button size="sm" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}

/** "Additional contacts" block, shown under the primary contact. */
export function AdditionalContacts({ t, canWrite }: { t: TicketDetail; canWrite: boolean }) {
  const [adding, setAdding] = useState(false);
  const save = useSaveLinks(t.id, 'contacts');
  const list = t.additionalContacts ?? [];
  const setIds = (ids: number[]) => save.mutate({ contactIds: ids });
  return (
    <div className="space-y-1.5 border-t border-border pt-2">
      <div className="flex items-center justify-between">
        <span className={sectionLabel}>Additional contacts ({list.length})</span>
        {canWrite && !adding && (
          <Button size="sm" variant="ghost" className="h-6" onClick={() => setAdding(true)}>
            <Plus /> Add
          </Button>
        )}
      </div>
      {list.length === 0 && !adding && <p className="text-xs text-muted">None.</p>}
      <ul className="space-y-1">
        {list.map((c: LinkedContact) => (
          <li key={c.id} className="flex items-start gap-1.5 text-[13px]">
            <UserRound className="mt-0.5 size-3.5 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <Link to={`/contacts/${c.id}`} className="font-medium hover:text-primary">
                {c.name}
              </Link>
              <div className="flex flex-wrap gap-x-2 text-xs text-muted">
                {c.email && (
                  <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:text-primary">
                    <Mail className="size-3" /> {c.email}
                  </a>
                )}
                {(c.phone || c.mobile) && (
                  <a href={`tel:${c.phone ?? c.mobile}`} className="inline-flex items-center gap-1 hover:text-primary">
                    <Phone className="size-3" /> {c.phone ?? c.mobile}
                  </a>
                )}
              </div>
            </div>
            {canWrite && <RemoveButton label={`Remove ${c.name}`} disabled={save.isPending} onClick={() => setIds(list.filter((x) => x.id !== c.id).map((x) => x.id))} />}
          </li>
        ))}
      </ul>
      {adding && (
        <AddRow label="Add a contact" onCancel={() => setAdding(false)}>
          <EntityPicker
            kind="contact"
            value={null}
            placeholder="Find a contact of this company…"
            filter={{ companyId: t.companyId }}
            clearable={false}
            onChange={(id) => {
              if (!id) return;
              if (id === t.contactId || list.some((x) => x.id === id)) return toast.info('That contact is already on the ticket');
              setIds([...list.map((x) => x.id), id]);
              setAdding(false);
            }}
          />
        </AddRow>
      )}
    </div>
  );
}

/** "Additional configuration items" block, shown under the primary CI. */
export function AdditionalCis({ t, canWrite }: { t: TicketDetail; canWrite: boolean }) {
  const [adding, setAdding] = useState(false);
  const save = useSaveLinks(t.id, 'cis');
  const list = t.additionalCis ?? [];
  const setIds = (ids: number[]) => save.mutate({ ciIds: ids });
  return (
    <div className="space-y-1.5 border-t border-border pt-2">
      <div className="flex items-center justify-between">
        <span className={sectionLabel}>Additional CIs ({list.length})</span>
        {canWrite && !adding && (
          <Button size="sm" variant="ghost" className="h-6" onClick={() => setAdding(true)}>
            <Plus /> Add
          </Button>
        )}
      </div>
      {list.length === 0 && !adding && <p className="text-xs text-muted">None. Add every device, account or service this ticket touches.</p>}
      <ul className="space-y-1">
        {list.map((c: LinkedCi) => (
          <li key={c.id} className="flex items-start gap-1.5 text-[13px]">
            <HardDrive className="mt-0.5 size-3.5 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <Link to={`/assets/${c.id}`} className={cn('font-medium hover:text-primary', c.lifecycleStatus !== 'active' && 'text-muted line-through')}>
                {c.name}
              </Link>
              <div className="truncate text-xs text-muted">{[c.ciTypeName, c.serialNumber].filter(Boolean).join(' · ') || '—'}</div>
            </div>
            {canWrite && <RemoveButton label={`Remove ${c.name}`} disabled={save.isPending} onClick={() => setIds(list.filter((x) => x.id !== c.id).map((x) => x.id))} />}
          </li>
        ))}
      </ul>
      {adding && (
        <AddRow label="Add a configuration item" onCancel={() => setAdding(false)}>
          <EntityPicker
            kind="ci"
            value={null}
            placeholder="Find a CI of this company…"
            filter={{ companyId: t.companyId }}
            clearable={false}
            onChange={(id) => {
              if (!id) return;
              if (id === t.configurationItemId || list.some((x) => x.id === id)) return toast.info('That CI is already on the ticket');
              setIds([...list.map((x) => x.id), id]);
              setAdding(false);
            }}
          />
        </AddRow>
      )}
    </div>
  );
}

/** Primary resource (the assignee) with its role, plus secondary resources with theirs. */
export function ResourcesCard({ t, canWrite, onPatch }: { t: TicketDetail; canWrite: boolean; onPatch: (p: Record<string, unknown>) => void }) {
  const L = useLookups().data;
  const [adding, setAdding] = useState(false);
  const save = useSaveLinks(t.id, 'resources');
  const list = t.secondaryResources ?? [];
  const roles = (L?.resourceRoles ?? []).filter((r) => r.isActive !== false);
  const roleOptions = (current: number | null) => roles.concat((L?.resourceRoles ?? []).filter((r) => r.id === current && r.isActive === false));
  const send = (next: { userId: number; roleId: number | null }[]) => save.mutate({ resources: next });
  const current = list.map((r) => ({ userId: r.userId, roleId: r.roleId }));
  const candidates = (L?.users ?? []).filter((u) => u.isActive && u.isTechnician !== false && u.id !== t.assignedUserId && !list.some((r) => r.userId === u.id));

  const roleSelect = (value: number | null, onChange: (v: number | null) => void, label: string) => (
    <Select
      aria-label={label}
      className="h-7 w-36 shrink-0 text-xs"
      value={value ?? ''}
      disabled={!canWrite || save.isPending}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
    >
      <option value="">No role</option>
      {roleOptions(value).map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
        </option>
      ))}
    </Select>
  );

  return (
    <div className="space-y-2 text-[13px]">
      <div>
        <div className={cn(sectionLabel, 'mb-1')}>Primary resource</div>
        {t.assignedUserId ? (
          <div className="flex items-center gap-1.5">
            <UserRound className="size-3.5 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate font-medium">{t.assigneeName}</span>
            {roles.length > 0 && roleSelect(t.primaryResourceRoleId, (v) => onPatch({ primaryResourceRoleId: v }), 'Role of the primary resource')}
          </div>
        ) : (
          <p className="text-xs text-muted">Unassigned.</p>
        )}
      </div>
      <div className="space-y-1.5 border-t border-border pt-2">
        <div className="flex items-center justify-between">
          <span className={sectionLabel}>Secondary resources ({list.length})</span>
          {canWrite && !adding && candidates.length > 0 && (
            <Button size="sm" variant="ghost" className="h-6" onClick={() => setAdding(true)}>
              <Plus /> Add
            </Button>
          )}
        </div>
        {list.length === 0 && !adding && <p className="text-xs text-muted">None.</p>}
        <ul className="space-y-1">
          {list.map((r: LinkedResource) => (
            <li key={r.userId} className="flex items-center gap-1.5">
              <Users className="size-3.5 shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">{r.name}</span>
              {roles.length > 0 && roleSelect(r.roleId, (v) => send(current.map((x) => (x.userId === r.userId ? { ...x, roleId: v } : x))), `Role of ${r.name}`)}
              {canWrite && <RemoveButton label={`Remove ${r.name}`} disabled={save.isPending} onClick={() => send(current.filter((x) => x.userId !== r.userId))} />}
            </li>
          ))}
        </ul>
        {adding && (
          <AddRow label="Add a secondary resource" onCancel={() => setAdding(false)}>
            <Select
              autoFocus
              aria-label="Secondary resource"
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                send([...current, { userId: Number(e.target.value), roleId: null }]);
                setAdding(false);
              }}
            >
              <option value="">Choose a technician…</option>
              {candidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.firstName} {u.lastName}
                </option>
              ))}
            </Select>
          </AddRow>
        )}
      </div>
      <div className="border-t border-border pt-2">
        <Checkbox
          label="Notify resources when a note is added"
          checked={!!t.notifyResourcesOnNote}
          disabled={!canWrite}
          onChange={(e) => onPatch({ notifyResourcesOnNote: e.target.checked })}
        />
      </div>
    </div>
  );
}
