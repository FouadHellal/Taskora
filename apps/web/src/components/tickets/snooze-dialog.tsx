import { useState } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Dialog } from '../ui/overlays';
import { toLocalInput } from '@/lib/utils';

const at9 = (d: Date) => {
  d.setHours(9, 0, 0, 0);
  return d;
};

/** Quick snooze choices: tomorrow, next Monday, in a week (all at 09:00 local time). */
export function snoozeOptions(now = new Date()) {
  const tomorrow = at9(new Date(now.getTime() + 86400_000));
  const monday = new Date(now);
  monday.setDate(now.getDate() + (((8 - now.getDay()) % 7) || 7));
  const week = at9(new Date(now.getTime() + 7 * 86400_000));
  return [
    { label: 'Tomorrow 09:00', at: tomorrow },
    { label: 'Next Monday 09:00', at: at9(monday) },
    { label: 'In one week', at: week },
  ];
}

/** Snooze a ticket until a date: it leaves the queues and comes back by itself. */
export function SnoozeDialog({ open, onOpenChange, onSnooze, loading }: { open: boolean; onOpenChange: (o: boolean) => void; onSnooze: (iso: string) => void; loading?: boolean }) {
  const [custom, setCustom] = useState(() => toLocalInput(snoozeOptions()[0]!.at));
  const valid = !!custom && new Date(custom).getTime() > Date.now();
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Snooze ticket"
      description="The ticket is hidden from queues and the board until this date, then comes back by itself. Its SLA keeps running unless the status pauses it."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={!valid} loading={loading} onClick={() => onSnooze(new Date(custom).toISOString())}>
            Snooze until this date
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {snoozeOptions().map((o) => (
            <Button key={o.label} size="sm" onClick={() => onSnooze(o.at.toISOString())} disabled={loading}>
              {o.label}
            </Button>
          ))}
        </div>
        <label className="block text-[12px] font-medium">
          Or pick a date and time
          <Input type="datetime-local" className="mt-1" value={custom} onChange={(e) => setCustom(e.target.value)} aria-invalid={!valid} />
        </label>
        {!valid && <p className="text-xs text-danger">Pick a moment in the future.</p>}
      </div>
    </Dialog>
  );
}
