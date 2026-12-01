import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, type Paginated } from '@/lib/api';
import { Button } from '../ui/button';
import { Checkbox, Input, Select, Textarea } from '../ui/input';
import { Dialog } from '../ui/overlays';
import { FormField, FormGrid, handleFormError } from '../form';
import { EntityPicker } from '../entity-picker';
import { CustomFieldsEditor } from '../custom-fields';

export interface ContactRecord {
  id: number;
  companyId: number;
  companyName?: string;
  locationId: number | null;
  firstName: string;
  lastName: string;
  title: string | null;
  department: string | null;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  isActive: boolean;
  isPrimary: boolean;
  notes: string | null;
  customFields: Record<string, unknown>;
  middleName?: string | null;
  namePrefix?: string | null;
  nameSuffix?: string | null;
  externalId?: string | null;
  email2?: string | null;
  email3?: string | null;
  phoneExt?: string | null;
  altPhone?: string | null;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  linkedinUrl?: string | null;
  xUrl?: string | null;
  facebookUrl?: string | null;
  alertContactDetail?: string | null;
  alertTicketDetail?: string | null;
  isBillingContact?: boolean;
  optOutTickets?: boolean;
  optOutSales?: boolean;
  optOutSurveys?: boolean;
}

type Values = Omit<ContactRecord, 'id' | 'companyName'>;

export function ContactFormDialog({
  open,
  onOpenChange,
  contact,
  companyId,
  companyName,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  contact?: ContactRecord | null;
  companyId?: number;
  companyName?: string;
  onSaved?: (c: ContactRecord) => void;
}) {
  const qc = useQueryClient();
  const empty: Values = {
    companyId: companyId ?? 0,
    locationId: null,
    firstName: '',
    lastName: '',
    title: '',
    department: '',
    email: '',
    phone: '',
    mobile: '',
    isActive: true,
    isPrimary: false,
    notes: '',
    customFields: {},
    middleName: '',
    namePrefix: '',
    nameSuffix: '',
    externalId: '',
    email2: '',
    email3: '',
    phoneExt: '',
    altPhone: '',
    address1: '',
    address2: '',
    city: '',
    state: '',
    postalCode: '',
    country: '',
    linkedinUrl: '',
    xUrl: '',
    facebookUrl: '',
    alertContactDetail: '',
    alertTicketDetail: '',
    isBillingContact: false,
    optOutTickets: false,
    optOutSales: false,
    optOutSurveys: false,
  };
  const form = useForm<Values>({ defaultValues: empty });
  const { register, handleSubmit, reset, control, setError, watch, formState } = form;
  useEffect(() => {
    if (open) reset(contact ? { ...empty, ...Object.fromEntries(Object.entries(contact).map(([k, v]) => [k, v ?? (typeof (empty as never)[k] === 'string' ? '' : v)])) } : empty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contact, reset]);
  const cid = watch('companyId');
  const locations = useQuery({
    queryKey: ['locations', 'company', cid],
    queryFn: () => api.get<Paginated<{ id: number; name: string }>>('/locations', { companyId: cid, pageSize: 100 }),
    enabled: !!cid && open,
  });
  const save = useMutation({
    mutationFn: (v: Values) => (contact ? api.patch<ContactRecord>(`/contacts/${contact.id}`, v) : api.post<ContactRecord>('/contacts', v)),
    onSuccess: (row) => {
      toast.success(contact ? 'Contact updated' : 'Contact created');
      qc.invalidateQueries({ queryKey: ['contacts'] });
      qc.invalidateQueries({ queryKey: ['contact', row.id] });
      qc.invalidateQueries({ queryKey: ['company'] });
      onOpenChange(false);
      onSaved?.(row);
    },
    onError: (e) => handleFormError(e, setError),
  });
  const err = (k: keyof Values) => formState.errors[k]?.message as string | undefined;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? `Edit ${contact.firstName} ${contact.lastName}` : 'New contact'}
      size="lg"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={handleSubmit((v) => save.mutate(v))}>
            {contact ? 'Save changes' : 'Create contact'}
          </Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit((v) => save.mutate(v))}>
        <FormGrid cols={2}>
          <FormField label="Company" required error={err('companyId')}>
            <Controller
              control={control}
              name="companyId"
              render={({ field }) => <EntityPicker kind="company" value={field.value || null} label={contact?.companyName ?? companyName} onChange={(id) => field.onChange(id ?? 0)} clearable={false} />}
            />
          </FormField>
          <FormField label="Location">
            <Select {...register('locationId', { setValueAs: (v) => (v ? Number(v) : null) })} placeholder="—" options={(locations.data?.data ?? []).map((l) => ({ value: l.id, label: l.name }))} />
          </FormField>
          <FormField label="First name" required error={err('firstName')}>
            <Input {...register('firstName')} />
          </FormField>
          <FormField label="Last name" required error={err('lastName')}>
            <Input {...register('lastName')} />
          </FormField>
          <FormGrid cols={3} className="sm:col-span-2">
            <FormField label="Prefix">
              <Input {...register('namePrefix')} placeholder="Mr, Ms, Dr" maxLength={20} />
            </FormField>
            <FormField label="Middle name">
              <Input {...register('middleName')} />
            </FormField>
            <FormField label="Suffix">
              <Input {...register('nameSuffix')} maxLength={20} />
            </FormField>
          </FormGrid>
          <FormField label="Job title">
            <Input {...register('title')} />
          </FormField>
          <FormField label="Department">
            <Input {...register('department')} />
          </FormField>
          <FormField label="E-mail" error={err('email')}>
            <Input type="email" {...register('email')} />
          </FormField>
          <FormField label="Phone">
            <div className="flex gap-2">
              <Input {...register('phone')} />
              <Input {...register('phoneExt')} placeholder="Ext." aria-label="Extension" className="w-20" maxLength={20} />
            </div>
          </FormField>
          <FormField label="E-mail 2" error={err('email2')}>
            <Input type="email" {...register('email2')} />
          </FormField>
          <FormField label="E-mail 3" error={err('email3')}>
            <Input type="email" {...register('email3')} />
          </FormField>
          <FormField label="Alternate phone">
            <Input {...register('altPhone')} />
          </FormField>
          <FormField label="External ID" hint="ID of this person in another system (HR, M365…)">
            <Input {...register('externalId')} />
          </FormField>
          <FormField label="Mobile">
            <Input {...register('mobile')} />
          </FormField>
          <div className="flex flex-wrap items-end gap-4 pb-2">
            <Checkbox label="Active" {...register('isActive')} />
            <Checkbox label="Primary contact" {...register('isPrimary')} />
            <Checkbox label="Billing contact" {...register('isBillingContact')} />
          </div>
        </FormGrid>
        <details className="rounded-[var(--radius)] border border-border px-3 py-2" open={!!(contact?.address1 || contact?.city)}>
          <summary className="cursor-pointer text-[13px] font-medium">Address</summary>
          <FormGrid cols={2} className="mt-3">
            <FormField label="Address line 1">
              <Input {...register('address1')} />
            </FormField>
            <FormField label="Address line 2">
              <Input {...register('address2')} />
            </FormField>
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
        </details>
        <details className="rounded-[var(--radius)] border border-border px-3 py-2" open={!!(contact?.linkedinUrl || contact?.xUrl || contact?.facebookUrl)}>
          <summary className="cursor-pointer text-[13px] font-medium">Social</summary>
          <FormGrid cols={3} className="mt-3">
            <FormField label="LinkedIn">
              <Input type="url" {...register('linkedinUrl')} placeholder="https://" />
            </FormField>
            <FormField label="X">
              <Input type="url" {...register('xUrl')} placeholder="https://" />
            </FormField>
            <FormField label="Facebook">
              <Input type="url" {...register('facebookUrl')} placeholder="https://" />
            </FormField>
          </FormGrid>
        </details>
        <fieldset className="rounded-[var(--radius)] border border-border px-3 py-2">
          <legend className="px-1 text-[13px] font-medium">Notification exclusions</legend>
          <div className="flex flex-wrap gap-4">
            <Checkbox label="No ticket e-mails" {...register('optOutTickets')} />
            <Checkbox label="No sales e-mails" {...register('optOutSales')} />
            <Checkbox label="No surveys" {...register('optOutSurveys')} />
          </div>
        </fieldset>
        <FormGrid cols={2}>
          <FormField label="Contact alert" hint="Yellow banner on this contact's page">
            <Textarea rows={2} {...register('alertContactDetail')} maxLength={2000} placeholder="e.g. VIP: always call before a remote session" />
          </FormField>
          <FormField label="Ticket alert" hint="Yellow banner on every ticket of this contact">
            <Textarea rows={2} {...register('alertTicketDetail')} maxLength={2000} />
          </FormField>
        </FormGrid>
        <Controller control={control} name="customFields" render={({ field }) => <CustomFieldsEditor entity="contact" value={field.value} onChange={field.onChange} errors={formState.errors} />} />
        <FormField label="Notes">
          <Textarea rows={3} {...register('notes')} />
        </FormField>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
