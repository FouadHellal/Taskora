import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, makeCompany, makeContact, userClient, type Client, type TestContext } from './helpers.js';
import { loadConfig } from '../src/config.js';
import { processInboundEmail } from '../src/jobs/inbound-email.js';
import { formatDatedNumber, ticketDay, ticketNumberInText } from '../src/lib/ticket-number.js';
import { diffRecords } from '../src/lib/change-log.js';

let ctx: TestContext;
let admin: Client & { userId: number };
let lookups: any;
let companyId: number;
const config = loadConfig({ NODE_ENV: 'test', UPLOAD_DIR: './.data/test-uploads' });

beforeAll(async () => {
  ctx = await createTestApp();
  admin = await userClient(ctx, 'administrator');
  lookups = (await admin.get('/api/v1/lookups')).body;
  companyId = (await makeCompany(admin, 'Les Aures School')).id;
});
afterAll(async () => ctx.close());

const newTicket = async (title: string, extra: Record<string, unknown> = {}) => {
  const r = await admin.post('/api/v1/tickets', { title, companyId, ...extra });
  expect(r.status).toBe(201);
  return r.body;
};

describe('ticket numbering', () => {
  it('formats dated numbers in the organization time zone', () => {
    // 23:30 UTC on 27 Nov is already 28 Nov in Algiers (UTC+1).
    const at = new Date('2026-11-27T23:30:00Z');
    expect(ticketDay(at, 'UTC')).toBe('20261127');
    expect(ticketDay(at, 'Africa/Algiers')).toBe('20261128');
    expect(ticketDay(at, 'Not/AZone')).toBe('20261127');
    expect(formatDatedNumber('20261127', 42)).toBe('T20261127.0042');
    expect(formatDatedNumber('20261127', 12345)).toBe('T20261127.12345');
  });

  it('keeps the sequential format by default', async () => {
    const t = await newTicket('Sequential ticket');
    expect(t.ticketNumber).toMatch(/^TKA-\d{6}$/);
  });

  it('numbers new tickets T + date + per-day counter when switched to dated, and old numbers keep working', async () => {
    const old = await newTicket('Before the switch');
    await admin.put('/api/v1/settings/system', { ticketNumberFormat: 'dated', timezone: 'UTC' });
    const a = await newTicket('Dated one');
    const b = await newTicket('Dated two');
    const day = ticketDay(new Date(), 'UTC');
    expect(a.ticketNumber).toBe(`T${day}.0001`);
    expect(b.ticketNumber).toBe(`T${day}.0002`);
    // The old ticket keeps its number and both formats can be looked up.
    expect((await admin.get(`/api/v1/tickets/${old.id}`)).body.ticketNumber).toBe(old.ticketNumber);
    expect((await admin.get(`/api/v1/tickets/lookup?number=${encodeURIComponent(old.ticketNumber.toLowerCase())}`)).body.id).toBe(old.id);
    expect((await admin.get(`/api/v1/tickets/lookup?number=${b.ticketNumber}`)).body.id).toBe(b.id);
    expect((await admin.get('/api/v1/tickets/lookup?number=T19990101.0001')).status).toBe(404);
  });

  it('finds both formats in e-mail subjects and threads replies to dated tickets', async () => {
    expect(ticketNumberInText('Re: [TKA-000142] Printer', 'TKA-')).toBe('TKA-000142');
    expect(ticketNumberInText('RE: [t20261127.0042] Printer', 'TKA-')).toBe('T20261127.0042');
    expect(ticketNumberInText('No number here', 'TKA-')).toBeNull();

    const contact = await makeContact(admin, companyId, 'Jean', 'Dupont');
    await admin.patch(`/api/v1/contacts/${contact.id}`, { email: 'jean.dupont@lesaures.com' });
    const t = await newTicket('Printer jam', { contactId: contact.id });
    expect(t.ticketNumber).toMatch(/^T\d{8}\.\d{4}$/);
    const r = await processInboundEmail(ctx.db, config, {
      messageId: '<dated-reply@example>',
      fromAddress: 'jean.dupont@lesaures.com',
      fromName: 'Jean Dupont',
      subject: `Re: [${t.ticketNumber}] Printer jam`,
      text: 'Still jammed.',
    });
    expect(r).toMatchObject({ status: 'appended', ticketId: t.id });
  });

  it('keeps imported dated numbers and moves the day counter past them', async () => {
    const day = ticketDay(new Date(), 'UTC');
    const csv = `title,company,ticketNumber\nImported,Les Aures School,T${day}.0050\n`;
    const res = await admin.post('/api/v1/imports', { entity: 'ticket', csv, dryRun: false });
    expect(res.status).toBeLessThan(300);
    const next = await newTicket('After import');
    expect(next.ticketNumber).toBe(`T${day}.0051`);
    await admin.put('/api/v1/settings/system', { ticketNumberFormat: 'sequential' });
  });
});

describe('SLA due dates', () => {
  it('computes first response, resolution plan and resolution deadlines, in that order', async () => {
    const priority = lookups.priorities.find((p: any) => p.isDefault) ?? lookups.priorities[0];
    const sla = await admin.post('/api/v1/settings/sla-policies', {
      name: 'Gold',
      targets: [{ priorityId: priority.id, firstResponseMinutes: 60, resolutionPlanMinutes: 240, resolutionMinutes: 480 }],
    });
    expect(sla.status).toBe(201);
    expect(sla.body.targets[0].resolutionPlanMinutes).toBe(240);
    const t = await newTicket('SLA check', { slaId: sla.body.id, priorityId: priority.id });
    const fr = new Date(t.firstResponseDueAt).getTime();
    const plan = new Date(t.resolutionPlanDueAt).getTime();
    const res = new Date(t.resolutionDueAt).getTime();
    expect(fr).toBeLessThan(plan);
    expect(plan).toBeLessThan(res);

    // A policy without a plan target leaves the plan deadline empty; changing SLA recomputes it.
    const plain = await admin.post('/api/v1/settings/sla-policies', {
      name: 'Basic',
      targets: [{ priorityId: priority.id, firstResponseMinutes: 60, resolutionMinutes: 480 }],
    });
    const moved = await admin.patch(`/api/v1/tickets/${t.id}`, { slaId: plain.body.id });
    expect(moved.body.resolutionPlanDueAt).toBeNull();
    expect(moved.body.resolutionDueAt).not.toBeNull();
  });
});

describe('change log', () => {
  it('compares records field by field and ignores bookkeeping columns', () => {
    const rows = diffRecords({ title: 'A', tags: [], updatedAt: 1, n: 1 }, { title: 'B', tags: [], updatedAt: 2, n: 1 });
    expect(rows).toEqual([{ field: 'title', oldValue: 'A', newValue: 'B' }]);
  });

  it('records ticket creation and field changes with readable names', async () => {
    const [p1, p2] = lookups.priorities;
    const t = await newTicket('Laptop will not boot', { priorityId: p1.id });
    await admin.patch(`/api/v1/tickets/${t.id}`, { title: 'Laptop will not start', priorityId: p2.id, externalTicketId: 'VEND-77' });
    const { data } = (await admin.get(`/api/v1/tickets/${t.id}/changes`)).body;
    const byField = Object.fromEntries(data.map((r: any) => [r.field, r]));
    expect(byField._created.newValue).toContain('Laptop will not boot');
    expect(byField.title).toMatchObject({ oldValue: 'Laptop will not boot', newValue: 'Laptop will not start', source: 'user' });
    expect(byField.priorityId).toMatchObject({ oldValue: p1.name, newValue: p2.name });
    expect(byField.externalTicketId).toMatchObject({ oldValue: null, newValue: 'VEND-77' });
    expect(byField.title.changedByName).toBeTruthy();
    // No-op updates add nothing.
    await admin.patch(`/api/v1/tickets/${t.id}`, { title: 'Laptop will not start' });
    expect((await admin.get(`/api/v1/tickets/${t.id}/changes`)).body.data).toHaveLength(data.length);
  });

  it('records company, contact and CI changes, including the new Autotask fields', async () => {
    await admin.patch(`/api/v1/companies/${companyId}`, { classification: 'Gold', alertTicketDetail: 'Call before visiting', itglueOrgUrl: 'https://itglue.example/1' });
    const co = (await admin.get(`/api/v1/companies/${companyId}/changes`)).body.data.map((r: any) => r.field);
    expect(co).toEqual(expect.arrayContaining(['classification', 'alertTicketDetail', 'itglueOrgUrl']));

    const contact = await makeContact(admin, companyId, 'Amina', 'Belkacem');
    const c = await admin.patch(`/api/v1/contacts/${contact.id}`, { middleName: 'K.', optOutSurveys: true, email2: 'Amina@Example.com' });
    expect(c.body).toMatchObject({ middleName: 'K.', optOutSurveys: true, email2: 'amina@example.com' });
    const cl = (await admin.get(`/api/v1/contacts/${contact.id}/changes`)).body.data.map((r: any) => r.field);
    expect(cl).toEqual(expect.arrayContaining(['_created', 'middleName', 'optOutSurveys', 'email2']));

    const ci = await admin.post('/api/v1/configuration-items', { name: 'LAURES-PC01', ciTypeId: lookups.ciTypes[0].id, companyId });
    expect(ci.status).toBe(201);
    await admin.patch(`/api/v1/configuration-items/${ci.body.id}`, { referenceNumber: 'REF-1', itglueUrl: 'https://itglue.example/c/9' });
    const ch = (await admin.get(`/api/v1/configuration-items/${ci.body.id}/changes`)).body.data.map((r: any) => r.field);
    expect(ch).toEqual(expect.arrayContaining(['_created', 'referenceNumber', 'itglueUrl']));
  });

  it('refuses CI type fields meant for passwords (they belong in IT Glue)', async () => {
    const bad = await admin.post('/api/v1/settings/ci-types', { name: 'Router', fieldSet: [{ key: 'adminPassword', label: 'Admin password' }] });
    expect(bad.status).toBe(400);
    const ok = await admin.post('/api/v1/settings/ci-types', { name: 'Domain name', category: 'domain', fieldSet: [{ key: 'registrar', label: 'Registrar' }, { key: 'expires', label: 'Expires', type: 'date' }] });
    expect(ok.status).toBe(201);
    expect(ok.body.fieldSet).toHaveLength(2);
  });

  it('manages resource roles and LiveLinks', async () => {
    const role = await admin.post('/api/v1/settings/resource-roles', { name: 'Network engineer', hourlyRate: 90 });
    expect(role.status).toBe(201);
    const link = await admin.post('/api/v1/settings/live-links', { name: 'Open in IT Glue', entityType: 'company', urlTemplate: 'https://itglue.example/search?q={{companyName}}' });
    expect(link.status).toBe(201);
    expect((await admin.post('/api/v1/settings/live-links', { name: 'Bad', entityType: 'company', urlTemplate: 'javascript:alert(1)' })).status).toBe(400);
    const l = (await admin.get('/api/v1/lookups')).body;
    expect(l.resourceRoles.map((r: any) => r.name)).toContain('Network engineer');
    expect(l.liveLinks.map((r: any) => r.name)).toContain('Open in IT Glue');
  });
});

describe('company billing contact', () => {
  it('must belong to the company and is returned by name', async () => {
    const own = await makeContact(admin, companyId, 'Billing', 'Person');
    const other = await makeCompany(admin, 'Someone Else');
    const stranger = await makeContact(admin, other.id, 'Not', 'Ours');
    expect((await admin.patch(`/api/v1/companies/${companyId}`, { billingContactId: stranger.id })).status).toBe(400);
    expect((await admin.patch(`/api/v1/companies/${companyId}`, { billingContactId: own.id })).status).toBe(200);
    expect((await admin.get(`/api/v1/companies/${companyId}`)).body.billingContactName).toBe('Billing Person');
  });
});

describe('inbound e-mail header and original message', () => {
  it('keeps From/To/Cc/Subject on the note and the original .eml on the ticket', async () => {
    const contact = await makeContact(admin, companyId, 'Eml', 'Sender');
    await admin.patch(`/api/v1/contacts/${contact.id}`, { email: 'eml.sender@lesaures.com' });
    const t = (await admin.post('/api/v1/tickets', { title: 'Mail with header', companyId, contactId: contact.id })).body;
    const raw = Buffer.from(`From: Eml Sender <eml.sender@lesaures.com>\r\nSubject: Re: [${t.ticketNumber}] Mail with header\r\n\r\nHello`);
    const r = await processInboundEmail(ctx.db, config, {
      messageId: '<eml-test@example>',
      fromAddress: 'eml.sender@lesaures.com',
      fromName: 'Eml Sender',
      subject: `Re: [${t.ticketNumber}] Mail with header`,
      text: 'Hello',
      to: ['support@example.test'],
      cc: ['boss@lesaures.com'],
      raw,
    });
    expect(r.status).toBe('appended');
    const note = (await admin.get(`/api/v1/tickets/${t.id}/timeline`)).body.data.find((i: any) => i.kind === 'note' && i.note.kind === 'email').note;
    expect(note).toMatchObject({ emailFrom: 'Eml Sender <eml.sender@lesaures.com>', emailTo: ['support@example.test'], emailCc: ['boss@lesaures.com'] });
    expect(note.emailSubject).toContain(t.ticketNumber);
    const files = (await admin.get(`/api/v1/attachments/ticket/${t.id}`)).body.data;
    const eml = files.find((f: any) => f.id === note.emlAttachmentId);
    expect(eml.fileName).toMatch(/^email-\d{8}-\d{4}\.eml$/);
  });
});
