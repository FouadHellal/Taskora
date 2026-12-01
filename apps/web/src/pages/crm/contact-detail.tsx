import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Mail, MapPin, Pencil, Phone, Printer, Smartphone, Ticket, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate } from '@/lib/utils';
import { PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardBody, CardHeader, EmptyState, Field, PageLoader } from '@/components/ui/misc';
import { ConfirmDialog, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlays';
import { ContactFormDialog, type ContactRecord } from '@/components/forms/contact-form';
import { CustomFieldsView } from '@/components/custom-fields';
import { RelatedCis, RelatedTickets } from '@/components/related-tables';
import { handleFormError } from '@/components/form';
import { PortalAccessCard } from '@/components/forms/portal-access';
import { AlertBanner, CopyButton, RecordTitleBar, RecordToolbar } from '@/components/record';
import { ChangesPanel } from '@/components/record/changes-panel';
import { RecordNotes, RecordTodos } from '@/components/record/record-notes';
import { LiveLinksMenu } from '@/components/record/live-links-menu';
import { Tooltip } from '@/components/ui/overlays';

interface ContactDetail extends ContactRecord {
  companyName: string;
  companyPhone: string | null;
  locationName: string | null;
  portalEnabled: boolean;
  portalLastLoginAt: string | null;
  portalRole: string;
  portalPasswordSet: boolean;
  createdAt: string;
  updatedAt: string;
}

export default function ContactDetailPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { can, me } = useAuth();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const q = useQuery({ queryKey: ['contact', id], queryFn: () => api.get<ContactDetail>(`/contacts/${id}`) });
  const remove = useMutation({
    mutationFn: () => api.delete(`/contacts/${id}`),
    onSuccess: () => {
      toast.success('Contact deleted');
      qc.invalidateQueries({ queryKey: ['contacts'] });
      navigate('/contacts');
    },
    onError: (e) => handleFormError(e),
  });
  if (q.isLoading) return <PageLoader />;
  if (!q.data) return <EmptyState title="Contact not found" />;
  const c = q.data;
  const name = `${c.firstName} ${c.lastName}`;
  const fullName = [c.namePrefix, c.firstName, c.middleName, c.lastName, c.nameSuffix].filter(Boolean).join(' ');
  const address = [c.address1, c.address2, [c.postalCode, c.city].filter(Boolean).join(' '), c.state, c.country].filter(Boolean).join(', ');
  const optOuts = [c.optOutTickets && 'ticket e-mails', c.optOutSales && 'sales e-mails', c.optOutSurveys && 'surveys'].filter(Boolean) as string[];
  return (
    <div>
      <RecordTitleBar
        kind="Contact"
        title={fullName}
        context={
          <Link to={`/companies/${c.companyId}`} className="underline-offset-2 hover:underline">
            {c.companyName}
          </Link>
        }
        actions={<CopyButton value={c.email ?? fullName} label={c.email ? 'e-mail' : 'name'} className="text-brand-fg/80 hover:bg-white/15 hover:text-brand-fg" />}
      />
      <RecordToolbar>
        {can('tickets.write') && (
          <Button size="sm" variant="primary" onClick={() => navigate(`/tickets/new?companyId=${c.companyId}&contactId=${id}`)}>
            <Ticket /> New ticket
          </Button>
        )}
        {can('companies.write') && (
          <Button size="sm" onClick={() => setEditing(true)}>
            <Pencil /> Edit
          </Button>
        )}
        <span className="flex flex-wrap items-center gap-1.5 px-2 text-[12px] text-muted">
          {[c.title, c.department].filter(Boolean).join(' · ')}
          {c.isPrimary && <Badge tone="primary">Primary contact</Badge>}
          {c.isBillingContact && <Badge>Billing contact</Badge>}
          {!c.isActive && <Badge tone="warning">Inactive</Badge>}
        </span>
        <span className="ml-auto flex items-center gap-1">
          <LiveLinksMenu entity="contact" vars={{ contactId: c.id, contactEmail: c.email, firstName: c.firstName, lastName: c.lastName, companyName: c.companyName }} />
          <Tooltip content="Print view">
            <Button size="icon-sm" variant="ghost" aria-label="Print view" onClick={() => window.print()}>
              <Printer />
            </Button>
          </Tooltip>
          {can('companies.delete') && (
            <Tooltip content="Delete contact">
              <Button size="icon-sm" variant="ghost" onClick={() => setDeleting(true)} aria-label="Delete contact">
                <Trash2 />
              </Button>
            </Tooltip>
          )}
        </span>
      </RecordToolbar>
      {c.alertContactDetail && <AlertBanner title="Contact alert">{c.alertContactDetail}</AlertBanner>}
      {c.alertTicketDetail && <AlertBanner title="Ticket alert">{c.alertTicketDetail}</AlertBanner>}
      <div className="grid gap-4 p-5 xl:grid-cols-[320px_1fr]">
        <div className="space-y-4">
        <Card className="h-fit">
          <CardHeader title="Contact information" />
          <CardBody className="space-y-2.5 text-[13px]">
            <Link to={`/companies/${c.companyId}`} className="flex items-center gap-2 font-medium hover:text-primary">
              <Building2 className="size-3.5 text-muted" /> {c.companyName}
            </Link>
            {[c.email, c.email2, c.email3].filter(Boolean).map((e) => (
              <span key={e} className="flex items-center gap-2">
                <a href={`mailto:${e}`} className="flex min-w-0 items-center gap-2 text-primary hover:underline">
                  <Mail className="size-3.5 shrink-0" /> <span className="truncate">{e}</span>
                </a>
                <CopyButton value={e} label="e-mail" />
              </span>
            ))}
            {c.phone && (
              <a href={`tel:${c.phone}`} className="flex items-center gap-2 hover:text-primary">
                <Phone className="size-3.5 text-muted" /> {c.phone}
                {c.phoneExt ? <span className="text-muted">ext. {c.phoneExt}</span> : null}
              </a>
            )}
            {c.altPhone && (
              <a href={`tel:${c.altPhone}`} className="flex items-center gap-2 hover:text-primary">
                <Phone className="size-3.5 text-muted" /> {c.altPhone} <span className="text-xs text-muted">(alternate)</span>
              </a>
            )}
            {c.mobile && (
              <a href={`tel:${c.mobile}`} className="flex items-center gap-2 hover:text-primary">
                <Smartphone className="size-3.5 text-muted" /> {c.mobile}
              </a>
            )}
            {c.locationName && (
              <div className="flex items-center gap-2">
                <MapPin className="size-3.5 text-muted" /> {c.locationName}
              </div>
            )}
            {address && (
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 size-3.5 text-muted" /> {address}
              </div>
            )}
            {(c.linkedinUrl || c.xUrl || c.facebookUrl) && (
              <div className="flex flex-wrap gap-3 text-xs">
                {[['LinkedIn', c.linkedinUrl], ['X', c.xUrl], ['Facebook', c.facebookUrl]]
                  .filter(([, u]) => u && /^https?:\/\//i.test(u))
                  .map(([label, u]) => (
                    <a key={label} href={u!} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                      {label}
                    </a>
                  ))}
              </div>
            )}
            <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3">
              <Field label="External ID">{c.externalId}</Field>
              <Field label="Not sent">{optOuts.length ? optOuts.join(', ') : null}</Field>
              <Field label="Company phone">{c.companyPhone}</Field>
              <Field label="Created">{fmtDate(c.createdAt)}</Field>
              <CustomFieldsView entity="contact" value={c.customFields} />
            </dl>
            {c.notes && <p className="prose-note border-t border-border pt-3 text-xs text-muted">{c.notes}</p>}
          </CardBody>
        </Card>
        <PortalAccessCard contact={c} canWrite={can('companies.write')} />
        </div>
        <Card>
          <Tabs defaultValue="tickets">
            <div className="px-2">
              <TabsList className="border-b-0">
                <TabsTrigger value="tickets">Tickets</TabsTrigger>
                <TabsTrigger value="devices">Assigned devices</TabsTrigger>
                <TabsTrigger value="record-notes">Notes</TabsTrigger>
                <TabsTrigger value="todos">To-dos</TabsTrigger>
                <TabsTrigger value="changes">Changes</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="tickets" className="border-t border-border">
              <RelatedTickets filter={{ contactId: id }} scope="all" />
            </TabsContent>
            <TabsContent value="devices" className="border-t border-border">
              <RelatedCis filter={{ contactId: id }} hide={['Company', 'Assigned to']} />
            </TabsContent>
            <TabsContent value="record-notes" className="border-t border-border p-4">
              <RecordNotes entity="contact" id={id} canWrite={can('companies.write')} />
            </TabsContent>
            <TabsContent value="todos" className="border-t border-border p-4">
              <RecordTodos entity="contact" id={id} canWrite={can('companies.write')} />
            </TabsContent>
            <TabsContent value="changes" className="border-t border-border p-4">
              <ChangesPanel path={`/contacts/${id}/changes`} queryKey={['contact-changes', id]} />
            </TabsContent>
          </Tabs>
        </Card>
      </div>
      <ContactFormDialog open={editing} onOpenChange={setEditing} contact={c} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${name}?`}
        description={me?.superAdmin ? "Records that still use it will be listed so you can confirm a force delete." : "Contacts linked to tickets cannot be deleted; mark them inactive instead."}
        danger
        confirmLabel="Delete contact"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}
