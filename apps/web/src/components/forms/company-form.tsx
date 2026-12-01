import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { COMPANY_TYPE } from '@taskora/shared';
import { api } from '@/lib/api';
import { useLookups, opts, userOpts } from '@/lib/lookups';
import { Button } from '../ui/button';
import { Checkbox, Input, Select, Textarea } from '../ui/input';
import { Dialog } from '../ui/overlays';
import { FormField, FormGrid, FormSection, handleFormError } from '../form';
import { EntityPicker } from '../entity-picker';
import { CustomFieldsEditor } from '../custom-fields';

export interface CompanyRecord {
  id: number;
  name: string;
  accountNumber: string | null;
  type: string;
  isActive: boolean;
  industry: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
  emailDomains?: string[];
  address1: string | null;
  address2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  parentCompanyId: number | null;
  parentCompanyName?: string | null;
  primaryContactId: number | null;
  primaryContactName?: string | null;
  accountManagerId: number | null;
  defaultSlaId: number | null;
  notes: string | null;
  customFields: Record<string, unknown>;
  billingContactId?: number | null;
  billingContactName?: string | null;
  classification?: string | null;
  status?: string | null;
  shortCode?: string | null;
  companyNumber?: string | null;
  taxId?: string | null;
  taxRegion?: string | null;
  serviceDeskLanguage?: string | null;
  invoiceLanguage?: string | null;
  territory?: string | null;
  phone2?: string | null;
  fax?: string | null;
  m365TenantId?: string | null;
  rmmSiteId?: string | null;
  itglueOrgUrl?: string | null;
  alertCompanyDetail?: string | null;
  alertTicketDetail?: string | null;
}

type FormValues = Omit<CompanyRecord, 'id' | 'emailDomains'> & { emailDomainsText: string };

const empty: FormValues = {
  name: '',
  accountNumber: '',
  type: 'customer',
  isActive: true,
  industry: '',
  website: '',
  phone: '',
  email: '',
  emailDomainsText: '',
  address1: '',
  address2: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
  parentCompanyId: null,
  primaryContactId: null,
  accountManagerId: null,
  defaultSlaId: null,
  notes: '',
  customFields: {},
  billingContactId: null,
  classification: '',
  status: '',
  shortCode: '',
  companyNumber: '',
  taxId: '',
  taxRegion: '',
  serviceDeskLanguage: '',
  invoiceLanguage: '',
  territory: '',
  phone2: '',
  fax: '',
  m365TenantId: '',
  rmmSiteId: '',
  itglueOrgUrl: '',
  alertCompanyDetail: '',
  alertTicketDetail: '',
};

export function CompanyFormDialog({
  open,
  onOpenChange,
  company,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  company?: CompanyRecord | null;
  onSaved?: (c: CompanyRecord) => void;
}) {
  const qc = useQueryClient();
  const lookups = useLookups();
  const form = useForm<FormValues>({ defaultValues: empty });
  const { register, handleSubmit, reset, setError, control, formState } = form;

  useEffect(() => {
    if (open)
      reset(
        company
          ? {
              ...empty,
              ...Object.fromEntries(Object.entries(company).map(([k, v]) => [k, v ?? (k in empty && typeof (empty as never)[k] === 'string' ? '' : v)])),
              emailDomainsText: (company.emailDomains ?? []).join(', '),
            }
          : empty,
      );
  }, [open, company, reset]);

  const save = useMutation({
    mutationFn: ({ emailDomainsText, ...rest }: FormValues) => {
      const values = { ...rest, emailDomains: emailDomainsText.split(/[,;\s]+/).map((d) => d.trim()).filter(Boolean) };
      return company ? api.patch<CompanyRecord>(`/companies/${company.id}`, values) : api.post<CompanyRecord>('/companies', values);
    },
    onSuccess: (row) => {
      toast.success(company ? 'Company updated' : 'Company created');
      qc.invalidateQueries({ queryKey: ['companies'] });
      qc.invalidateQueries({ queryKey: ['company', row.id] });
      onOpenChange(false);
      onSaved?.(row);
    },
    onError: (e) => handleFormError(e, ((name: string, error: { message: string }) => setError((name === 'emailDomains' ? 'emailDomainsText' : name) as keyof FormValues, error)) as never),
  });

  const err = (k: keyof FormValues) => formState.errors[k]?.message as string | undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={company ? `Edit ${company.name}` : 'New company'}
      size="lg"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={handleSubmit((v) => save.mutate(v))}>
            {company ? 'Save changes' : 'Create company'}
          </Button>
        </>
      }
    >
      <form className="space-y-5" onSubmit={handleSubmit((v) => save.mutate(v))}>
        <FormSection title="General">
          <FormGrid cols={3}>
            <FormField label="Company name" required error={err('name')} className="sm:col-span-2">
              <Input {...register('name')} aria-invalid={!!err('name')} />
            </FormField>
            <FormField label="Account number" error={err('accountNumber')}>
              <Input {...register('accountNumber')} placeholder="e.g. NS-001" />
            </FormField>
            <FormField label="Type">
              <Select {...register('type')} options={COMPANY_TYPE.values.map((v) => ({ value: v, label: COMPANY_TYPE.labels[v] }))} />
            </FormField>
            <FormField label="Industry">
              <Input {...register('industry')} />
            </FormField>
            <FormField label="Account manager">
              <Select {...register('accountManagerId', { setValueAs: (v) => (v ? Number(v) : null) })} placeholder="—" options={userOpts(lookups.data?.users, company?.accountManagerId, false)} />
            </FormField>
            <FormField label="Parent company">
              <Controller
                control={control}
                name="parentCompanyId"
                render={({ field }) => <EntityPicker kind="company" value={field.value} onChange={field.onChange} label={company?.parentCompanyName} placeholder="None" />}
              />
            </FormField>
            {company && (
              <FormField label="Primary contact">
                <Controller
                  control={control}
                  name="primaryContactId"
                  render={({ field }) => (
                    <EntityPicker kind="contact" value={field.value} onChange={field.onChange} label={company.primaryContactName} filter={{ companyId: company.id }} placeholder="None" />
                  )}
                />
              </FormField>
            )}
            <FormField label="Default SLA" hint="Used when no contract SLA applies">
              <Select {...register('defaultSlaId', { setValueAs: (v) => (v ? Number(v) : null) })} placeholder="System default" options={opts(lookups.data?.slaPolicies, company?.defaultSlaId)} />
            </FormField>
          </FormGrid>
          <Checkbox label="Active" {...register('isActive')} />
        </FormSection>
        <FormSection title="Classification">
          <FormGrid cols={3}>
            <FormField label="Classification" hint="e.g. Gold, Managed services">
              <Input {...register('classification')} list="company-classifications" />
            </FormField>
            <FormField label="Status" hint="e.g. Active client, Onboarding">
              <Input {...register('status')} />
            </FormField>
            <FormField label="Territory">
              <Input {...register('territory')} />
            </FormField>
            <FormField label="Short code" hint="Used in reports and LiveLinks">
              <Input {...register('shortCode')} maxLength={20} />
            </FormField>
            <FormField label="Company number">
              <Input {...register('companyNumber')} />
            </FormField>
            {company && (
              <FormField label="Main billing contact">
                <Controller
                  control={control}
                  name="billingContactId"
                  render={({ field }) => (
                    <EntityPicker kind="contact" value={field.value ?? null} onChange={field.onChange} label={company.billingContactName} filter={{ companyId: company.id }} placeholder="None" />
                  )}
                />
              </FormField>
            )}
          </FormGrid>
          <datalist id="company-classifications">
            {['Managed services', 'Gold', 'Silver', 'Bronze', 'Break/fix', 'Prospect'].map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </FormSection>
        <FormSection title="Contact details">
          <FormGrid cols={3}>
            <FormField label="Main phone">
              <Input {...register('phone')} />
            </FormField>
            <FormField label="Alternate phone">
              <Input {...register('phone2')} />
            </FormField>
            <FormField label="Fax">
              <Input {...register('fax')} />
            </FormField>
            <FormField label="Primary e-mail" error={err('email')}>
              <Input type="email" {...register('email')} />
            </FormField>
            <FormField label="Website">
              <Input {...register('website')} placeholder="https://" />
            </FormField>
          </FormGrid>
          <FormField
            label="E-mail domains"
            error={err('emailDomainsText')}
            hint="E-mails from these domains open tickets for this company, and unknown senders become contacts (e.g. lesaures.com). Separate several with commas. People with a personal address (gmail.com…) are matched when they are contacts."
          >
            <Input {...register('emailDomainsText')} placeholder="example.com" />
          </FormField>
        </FormSection>
        <FormSection title="Billing address">
          <FormGrid cols={2}>
            <FormField label="Address line 1">
              <Input {...register('address1')} />
            </FormField>
            <FormField label="Address line 2">
              <Input {...register('address2')} />
            </FormField>
          </FormGrid>
          <FormGrid cols={4}>
            <FormField label="Postal code">
              <Input {...register('postalCode')} />
            </FormField>
            <FormField label="City">
              <Input {...register('city')} />
            </FormField>
            <FormField label="State / region">
              <Input {...register('state')} />
            </FormField>
            <FormField label="Country">
              <Input {...register('country')} />
            </FormField>
          </FormGrid>
        </FormSection>
        <FormSection title="Administration">
          <FormGrid cols={4}>
            <FormField label="Tax ID">
              <Input {...register('taxId')} />
            </FormField>
            <FormField label="Tax region">
              <Input {...register('taxRegion')} />
            </FormField>
            <FormField label="Service desk language" hint="e.g. fr, en, nl">
              <Input {...register('serviceDeskLanguage')} maxLength={10} />
            </FormField>
            <FormField label="Invoice language">
              <Input {...register('invoiceLanguage')} maxLength={10} />
            </FormField>
          </FormGrid>
        </FormSection>
        <FormSection title="External systems">
          <FormGrid cols={3}>
            <FormField label="Microsoft 365 tenant ID">
              <Input {...register('m365TenantId')} className="font-mono" />
            </FormField>
            <FormField label="RMM site ID">
              <Input {...register('rmmSiteId')} className="font-mono" />
            </FormField>
            <FormField label="IT Glue organisation link" hint="Passwords stay in IT Glue; link to them, never copy them here.">
              <Input type="url" {...register('itglueOrgUrl')} placeholder="https://" />
            </FormField>
          </FormGrid>
        </FormSection>
        <FormSection title="Alerts">
          <FormGrid cols={2}>
            <FormField label="Company detail alert" hint="Yellow banner on this company's page">
              <Textarea rows={2} {...register('alertCompanyDetail')} maxLength={2000} placeholder="e.g. Managed services client: always check the contract before billing" />
            </FormField>
            <FormField label="Ticket alert" hint="Yellow banner on every ticket of this company and on the new-ticket form">
              <Textarea rows={2} {...register('alertTicketDetail')} maxLength={2000} placeholder="e.g. Call the office manager before any on-site visit" />
            </FormField>
          </FormGrid>
        </FormSection>
        <Controller control={control} name="customFields" render={({ field }) => <CustomFieldsEditor entity="company" value={field.value} onChange={field.onChange} errors={formState.errors} />} />
        <FormField label="Notes">
          <Textarea rows={3} {...register('notes')} />
        </FormField>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
