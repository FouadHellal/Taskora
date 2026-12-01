import { ExternalLink } from 'lucide-react';
import { Input } from '../ui/input';
import { Card, CardBody, CardHeader } from '../ui/misc';
import { CopyButton } from '../record';
import type { TicketDetail } from './ticket-types';

const isUrl = (v: string | null | undefined) => !!v && /^https?:\/\//i.test(v);

/** External ticket ID, documentation link and ticket folder link, editable in place (saved on blur). */
export function ReferencesCard({ t, canWrite, onPatch }: { t: TicketDetail & { documentationUrl?: string | null; folderUrl?: string | null }; canWrite: boolean; onPatch: (p: Record<string, unknown>) => void }) {
  const row = (key: 'externalTicketId' | 'documentationUrl' | 'folderUrl', label: string, url: boolean) => {
    const value = (t[key] as string | null | undefined) ?? '';
    return (
      <div key={key}>
        <div className="mb-1 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-subtle">
          {label}
          {value && <CopyButton value={value} label={label} />}
          {url && isUrl(value) && (
            <a href={value} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label}`} className="inline-flex size-5 items-center justify-center rounded-sm text-subtle hover:text-primary">
              <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
        {canWrite ? (
          <Input
            key={value}
            defaultValue={value}
            type={url ? 'url' : 'text'}
            placeholder={url ? 'https://' : '—'}
            maxLength={url ? 500 : 120}
            aria-label={label}
            className="h-7"
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v === value) return;
              if (url && v && !isUrl(v)) {
                e.target.setCustomValidity('Start the link with https:// or http://');
                e.target.reportValidity();
                return;
              }
              e.target.setCustomValidity('');
              onPatch({ [key]: v || null });
            }}
          />
        ) : (
          <div className="break-all text-[13px]">{value || <span className="text-subtle">—</span>}</div>
        )}
      </div>
    );
  };
  return (
    <Card>
      <CardHeader title="References" />
      <CardBody className="space-y-2.5">
        {row('externalTicketId', 'External ticket ID', false)}
        {row('documentationUrl', 'Documentation link', true)}
        {row('folderUrl', 'Ticket folder link', true)}
      </CardBody>
    </Card>
  );
}
