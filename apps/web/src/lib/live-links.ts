/**
 * LiveLinks: admin-defined URL templates (Administration → LiveLinks) shown in
 * the record toolbar, e.g. `https://itglue.example/search?q={{companyName}}`.
 * Placeholders are replaced with URL-encoded record values; unknown ones are
 * left empty. Only http(s) results are returned.
 */
export const LIVE_LINK_PLACEHOLDERS: Record<'ticket' | 'company' | 'contact' | 'ci', string[]> = {
  ticket: ['ticketId', 'ticketNumber', 'title', 'companyId', 'companyName', 'contactEmail', 'ciId', 'externalTicketId'],
  company: ['companyId', 'companyName', 'shortCode', 'm365TenantId', 'rmmSiteId'],
  contact: ['contactId', 'contactEmail', 'firstName', 'lastName', 'companyName'],
  ci: ['ciId', 'ciName', 'serialNumber', 'rmmDeviceId', 'companyName'],
};

export function fillLiveLink(template: string, vars: Record<string, string | number | null | undefined>): string | null {
  const url = template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => {
    const v = vars[key];
    return v === null || v === undefined ? '' : encodeURIComponent(String(v));
  });
  return /^https?:\/\//i.test(url) ? url : null;
}
