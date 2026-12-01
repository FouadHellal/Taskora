import { ChevronDown, ExternalLink } from 'lucide-react';
import { useLookups } from '@/lib/lookups';
import { fillLiveLink } from '@/lib/live-links';
import { Button } from '../ui/button';
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger } from '../ui/overlays';

/** "LiveLinks ▾" toolbar menu: the admin-defined links of one record type, filled with the record's values. */
export function LiveLinksMenu({ entity, vars }: { entity: 'ticket' | 'company' | 'contact' | 'ci'; vars: Record<string, string | number | null | undefined> }) {
  const L = useLookups().data;
  const links = (L?.liveLinks ?? [])
    .filter((l) => l.entityType === entity && l.isActive !== false)
    .map((l) => ({ ...l, url: fillLiveLink(l.urlTemplate, vars) }))
    .filter((l): l is typeof l & { url: string } => !!l.url);
  if (!links.length) return null;
  return (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <Button size="sm" variant="ghost">
          <ExternalLink /> LiveLinks <ChevronDown className="size-3" />
        </Button>
      </DropdownTrigger>
      <DropdownContent>
        {links.map((l) => (
          <DropdownItem key={l.id} onSelect={() => window.open(l.url, l.openInNewTab ? '_blank' : '_self', 'noopener,noreferrer')}>
            <ExternalLink /> {l.name}
          </DropdownItem>
        ))}
      </DropdownContent>
    </DropdownMenu>
  );
}
