import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { fmtDate } from '@/lib/utils';
import { Button } from '../ui/button';
import { Checkbox, Input } from '../ui/input';
import { Badge } from '../ui/misc';
import { ConfirmDialog, Tooltip } from '../ui/overlays';

export interface TicketCharge {
  id: number;
  description: string;
  quantity: number;
  unitPrice: number;
  unitCost: number | null;
  billable: boolean;
  chargedOn: string;
  invoiceId: number | null;
  productName: string | null;
  createdByName: string | null;
  total: number;
}

type ChargeList = { data: TicketCharge[]; totals: { all: number; billable: number } };
type Draft = { description: string; quantity: string; unitPrice: string; unitCost: string; billable: boolean; chargedOn: string };

const blank = (): Draft => ({ description: '', quantity: '1', unitPrice: '', unitCost: '', billable: true, chargedOn: new Date().toISOString().slice(0, 10) });
const money = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const chargesKey = (ticketId: number) => ['ticket-charges', ticketId];

/** Charges & expenses tab: parts, licences, travel… with billable totals. */
export function ChargesPanel({ ticketId, canWrite }: { ticketId: number; canWrite: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: chargesKey(ticketId), queryFn: () => api.get<ChargeList>(`/tickets/${ticketId}/charges`) });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<TicketCharge | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: chargesKey(ticketId) });
    qc.invalidateQueries({ queryKey: ['ticket-changes', ticketId] });
    qc.invalidateQueries({ queryKey: ['timeline', ticketId] });
  };
  const save = useMutation({
    mutationFn: (d: Draft) => {
      const body = { description: d.description, quantity: d.quantity, unitPrice: d.unitPrice || 0, unitCost: d.unitCost || null, billable: d.billable, chargedOn: d.chargedOn || null };
      return editing ? api.patch(`/tickets/${ticketId}/charges/${editing}`, body) : api.post(`/tickets/${ticketId}/charges`, body);
    },
    onSuccess: () => {
      toast.success(editing ? 'Charge updated' : 'Charge added');
      setDraft(null);
      setEditing(null);
      refresh();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not save the charge'),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/tickets/${ticketId}/charges/${id}`),
    onSuccess: () => {
      setDeleting(null);
      refresh();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Could not delete the charge'),
  });

  const rows = q.data?.data ?? [];
  const form = draft && (
    <form
      className="grid gap-2 rounded-[var(--radius)] border border-border bg-surface-2/50 p-3 sm:grid-cols-[1fr_80px_110px_110px_140px]"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(draft);
      }}
    >
      <label className="text-[11px] font-medium uppercase tracking-wide text-subtle">
        Description
        <Input autoFocus required value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} maxLength={500} placeholder="e.g. Switch 8-port PoE" className="mt-1" />
      </label>
      <label className="text-[11px] font-medium uppercase tracking-wide text-subtle">
        Quantity
        <Input type="number" min="0.01" step="any" required value={draft.quantity} onChange={(e) => setDraft({ ...draft, quantity: e.target.value })} className="mt-1" />
      </label>
      <label className="text-[11px] font-medium uppercase tracking-wide text-subtle">
        Unit price
        <Input type="number" min="0" step="0.01" value={draft.unitPrice} onChange={(e) => setDraft({ ...draft, unitPrice: e.target.value })} className="mt-1" />
      </label>
      <label className="text-[11px] font-medium uppercase tracking-wide text-subtle">
        Unit cost
        <Input type="number" min="0" step="0.01" value={draft.unitCost} onChange={(e) => setDraft({ ...draft, unitCost: e.target.value })} className="mt-1" placeholder="Optional" />
      </label>
      <label className="text-[11px] font-medium uppercase tracking-wide text-subtle">
        Date
        <Input type="date" value={draft.chargedOn} onChange={(e) => setDraft({ ...draft, chargedOn: e.target.value })} className="mt-1" />
      </label>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-5">
        <Checkbox label="Billable" checked={draft.billable} onChange={(e) => setDraft({ ...draft, billable: e.target.checked })} />
        <span className="ml-auto flex gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setDraft(null);
              setEditing(null);
            }}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" variant="primary" loading={save.isPending}>
            {editing ? 'Save charge' : 'Add charge'}
          </Button>
        </span>
      </div>
    </form>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        {q.data && (
          <span>
            Total {money(q.data.totals.all)} · billable <span className="font-medium text-foreground">{money(q.data.totals.billable)}</span>
          </span>
        )}
        {canWrite && !draft && (
          <Button size="sm" variant="primary" className="ml-auto" onClick={() => setDraft(blank())}>
            <Plus /> New charge
          </Button>
        )}
      </div>
      {form}
      {q.isLoading ? (
        <p className="py-6 text-center text-xs text-muted">Loading charges…</p>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted">
          <Receipt className="mx-auto mb-2 size-5 text-subtle" />
          No charges yet. Add parts, licences, travel or other expenses to bill with this ticket.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius)] border border-border scrollbar-thin">
          <table className="w-full min-w-[620px] text-[13px]">
            <thead>
              <tr className="border-b border-border bg-surface-2 text-left text-[11px] uppercase tracking-wide text-subtle">
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Description</th>
                <th className="px-3 py-2 text-right font-medium">Qty</th>
                <th className="px-3 py-2 text-right font-medium">Unit price</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
                <th className="px-3 py-2 font-medium">Billing</th>
                <th className="w-16 px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((c) => (
                <tr key={c.id} className="group align-top">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">{fmtDate(c.chargedOn)}</td>
                  <td className="px-3 py-2">
                    <div>{c.description}</div>
                    {c.createdByName && <div className="text-[11px] text-subtle">by {c.createdByName}</div>}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{c.quantity}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(c.unitPrice)}</td>
                  <td className="px-3 py-2 text-right font-medium tabular-nums">{money(c.total)}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {c.billable ? <Badge tone="success">Billable</Badge> : <Badge>Non-billable</Badge>}
                      {c.invoiceId && (
                        <Badge tone="info">
                          <Lock className="size-3" /> Invoiced
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-1.5">
                    {canWrite && !c.invoiceId && (
                      <div className="flex justify-end gap-0.5 opacity-60 group-hover:opacity-100 focus-within:opacity-100">
                        <Tooltip content="Edit charge">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Edit charge"
                            onClick={() => {
                              setEditing(c.id);
                              setDraft({ description: c.description, quantity: String(c.quantity), unitPrice: String(c.unitPrice), unitCost: c.unitCost == null ? '' : String(c.unitCost), billable: c.billable, chargedOn: c.chargedOn });
                            }}
                          >
                            <Pencil />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Delete charge">
                          <Button size="icon-sm" variant="ghost" aria-label="Delete charge" onClick={() => setDeleting(c)}>
                            <Trash2 />
                          </Button>
                        </Tooltip>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting ? `Delete "${deleting.description}"?` : 'Delete charge?'}
        description="The charge is removed from the ticket. This is recorded in the change history."
        confirmLabel="Delete charge"
        danger
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </div>
  );
}
