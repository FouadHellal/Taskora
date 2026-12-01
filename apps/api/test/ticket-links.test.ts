import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, makeCompany, makeContact, userClient, type Client, type TestContext } from './helpers.js';

let ctx: TestContext;
let admin: Client & { userId: number };
let tech: Client & { userId: number };
let lookups: any;
let companyId: number;
let otherCompanyId: number;

beforeAll(async () => {
  ctx = await createTestApp();
  admin = await userClient(ctx, 'administrator');
  tech = await userClient(ctx, 'technician');
  lookups = (await admin.get('/api/v1/lookups')).body;
  companyId = (await makeCompany(admin, 'Les Aures School')).id;
  otherCompanyId = (await makeCompany(admin, 'Other Client')).id;
});
afterAll(async () => ctx.close());

const ci = async (name: string, company = companyId) => {
  const r = await admin.post('/api/v1/configuration-items', { name, ciTypeId: lookups.ciTypes[0].id, companyId: company });
  expect(r.status).toBe(201);
  return r.body as { id: number };
};

describe('ticket links: additional CIs, contacts and secondary resources', () => {
  it('links several CIs to one ticket, shows them on the ticket and finds the ticket from each CI', async () => {
    const [pc1, pc2, printer] = [await ci('LAURES-PC01'), await ci('LAURES-PC02'), await ci('LAURES-PRN1')];
    const t = (await admin.post('/api/v1/tickets', { title: 'Cannot print from two PCs', companyId, configurationItemId: printer.id })).body;

    const put = await admin.put(`/api/v1/tickets/${t.id}/cis`, { ciIds: [pc1.id, pc2.id, printer.id] });
    expect(put.status).toBe(200);
    // The primary CI is not repeated as an additional one.
    expect(put.body.additionalCis.map((c: any) => c.name)).toEqual(['LAURES-PC01', 'LAURES-PC02']);

    const detail = (await admin.get(`/api/v1/tickets/${t.id}`)).body;
    expect(detail.additionalCis).toHaveLength(2);
    expect(detail.additionalContacts).toEqual([]);

    const byCi = (await admin.get(`/api/v1/tickets?configurationItemId=${pc2.id}`)).body.data.map((r: any) => r.id);
    expect(byCi).toContain(t.id);
    // A ticket without that CI is not listed.
    const other = (await admin.post('/api/v1/tickets', { title: 'Unrelated', companyId })).body;
    expect(byCi).not.toContain(other.id);
    expect((await admin.get(`/api/v1/tickets?configurationItemId=${printer.id}`)).body.data.map((r: any) => r.id)).toEqual([t.id]);

    // Removing one is logged in the change log and the timeline.
    await admin.put(`/api/v1/tickets/${t.id}/cis`, { ciIds: [pc1.id] });
    const changes = (await admin.get(`/api/v1/tickets/${t.id}/changes`)).body.data.filter((r: any) => r.field === 'additionalCis');
    expect(changes.map((r: any) => [r.oldValue, r.newValue])).toEqual(
      expect.arrayContaining([
        [null, 'LAURES-PC01'],
        [null, 'LAURES-PC02'],
        ['LAURES-PC02', null],
      ]),
    );
    const timeline = (await admin.get(`/api/v1/tickets/${t.id}/timeline`)).body.data;
    expect(timeline.some((i: any) => i.kind === 'event' && i.event.type === 'links_changed' && i.event.data.removed.includes('LAURES-PC02'))).toBe(true);
  });

  it('refuses CIs and contacts of another company', async () => {
    const foreign = await ci('OTHER-PC', otherCompanyId);
    const stranger = await makeContact(admin, otherCompanyId, 'Paul', 'Martin');
    const t = (await admin.post('/api/v1/tickets', { title: 'Link check', companyId })).body;
    expect((await admin.put(`/api/v1/tickets/${t.id}/cis`, { ciIds: [foreign.id] })).status).toBe(400);
    expect((await admin.put(`/api/v1/tickets/${t.id}/contacts`, { contactIds: [stranger.id] })).status).toBe(400);
    expect((await admin.put(`/api/v1/tickets/${t.id}/cis`, { ciIds: [999999] })).status).toBe(400);
  });

  it('adds additional contacts and finds the ticket from the contact', async () => {
    const primary = await makeContact(admin, companyId, 'Jean', 'Dupont');
    const extra = await makeContact(admin, companyId, 'Amina', 'Belkacem');
    const t = (await admin.post('/api/v1/tickets', { title: 'Shared mailbox', companyId, contactId: primary.id })).body;
    const r = await admin.put(`/api/v1/tickets/${t.id}/contacts`, { contactIds: [extra.id, primary.id] });
    expect(r.body.additionalContacts.map((c: any) => c.name)).toEqual(['Amina Belkacem']);
    const byContact = (await admin.get(`/api/v1/tickets?contactId=${extra.id}`)).body.data.map((x: any) => x.id);
    expect(byContact).toContain(t.id);
  });

  it('adds secondary resources with a role, changes the role and removes them', async () => {
    const role = (await admin.post('/api/v1/settings/resource-roles', { name: 'Field engineer' })).body;
    const t = (await admin.post('/api/v1/tickets', { title: 'On-site visit', companyId, assignedUserId: admin.userId })).body;
    const r = await admin.put(`/api/v1/tickets/${t.id}/resources`, {
      resources: [
        { userId: tech.userId, roleId: role.id },
        { userId: admin.userId }, // the primary resource is ignored
      ],
    });
    expect(r.status).toBe(200);
    expect(r.body.secondaryResources).toEqual([expect.objectContaining({ userId: tech.userId, roleName: 'Field engineer' })]);

    const r2 = await admin.put(`/api/v1/tickets/${t.id}/resources`, { resources: [{ userId: tech.userId, roleId: null }] });
    expect(r2.body.secondaryResources[0].roleId).toBeNull();
    expect((await admin.put(`/api/v1/tickets/${t.id}/resources`, { resources: [{ userId: tech.userId, roleId: 999999 }] })).status).toBe(400);

    const r3 = await admin.put(`/api/v1/tickets/${t.id}/resources`, { resources: [] });
    expect(r3.body.secondaryResources).toEqual([]);
    const fields = (await admin.get(`/api/v1/tickets/${t.id}/changes`)).body.data.filter((x: any) => x.field === 'secondaryResources');
    expect(fields.length).toBe(3);
  });

  it('creates a ticket with additional CIs, contacts and secondary resources in one request', async () => {
    const a = await ci('NEW-PC01');
    const b = await ci('NEW-PC02');
    const extra = await makeContact(admin, companyId, 'Karim', 'Saidi');
    const r = await admin.post('/api/v1/tickets', {
      title: 'Two PCs cannot reach the NAS',
      companyId,
      configurationItemId: a.id,
      additionalCiIds: [a.id, b.id],
      additionalContactIds: [extra.id],
      secondaryResources: [{ userId: tech.userId }],
      externalTicketId: 'VENDOR-42',
    });
    expect(r.status).toBe(201);
    const t = (await admin.get(`/api/v1/tickets/${r.body.id}`)).body;
    expect(t.additionalCis.map((c: any) => c.name)).toEqual(['NEW-PC02']);
    expect(t.additionalContacts.map((c: any) => c.name)).toEqual(['Karim Saidi']);
    expect(t.secondaryResources.map((c: any) => c.userId)).toEqual([tech.userId]);
    expect(t.externalTicketId).toBe('VENDOR-42');
    // A bad link rolls the whole creation back.
    const before = (await admin.get('/api/v1/tickets?pageSize=1')).body.total;
    const bad = await admin.post('/api/v1/tickets', { title: 'Rolled back', companyId, additionalCiIds: [999999] });
    expect(bad.status).toBe(400);
    expect((await admin.get('/api/v1/tickets?pageSize=1')).body.total).toBe(before);
  });

  it('needs write permission to change links', async () => {
    const readOnly = await userClient(ctx, 'read_only').catch(() => null);
    if (!readOnly) return;
    const t = (await admin.post('/api/v1/tickets', { title: 'Perm check', companyId })).body;
    expect((await readOnly.put(`/api/v1/tickets/${t.id}/cis`, { ciIds: [] })).status).toBe(403);
  });
});

describe('CI page data', () => {
  it('counts tickets where the CI is an additional CI and checks the contract company', async () => {
    const main = await ci('STATS-PRIMARY');
    const extra = await ci('STATS-EXTRA');
    await admin.post('/api/v1/tickets', { title: 'Uses both', companyId, configurationItemId: main.id, additionalCiIds: [extra.id] });
    const d = (await admin.get(`/api/v1/configuration-items/${extra.id}`)).body;
    expect(d.stats.totalTickets).toBe(1);
    expect(d.stats.openTickets).toBe(1);

    const otherContract = await admin.post('/api/v1/contracts', { name: 'Not theirs', companyId: otherCompanyId, type: 'time_materials', startDate: '2026-01-01', hourlyRate: 90 });
    expect(otherContract.status).toBe(201);
    expect((await admin.patch(`/api/v1/configuration-items/${extra.id}`, { contractId: otherContract.body.id })).status).toBe(400);
    const own = await admin.post('/api/v1/contracts', { name: 'Theirs', companyId, type: 'time_materials', startDate: '2026-01-01', hourlyRate: 90 });
    const ok = await admin.patch(`/api/v1/configuration-items/${extra.id}`, { contractId: own.body.id, installedById: admin.userId, referenceNumber: 'PO-7781' });
    expect(ok.status).toBe(200);
    const d2 = (await admin.get(`/api/v1/configuration-items/${extra.id}`)).body;
    expect(d2).toMatchObject({ contractName: 'Theirs', referenceNumber: 'PO-7781' });
    expect(d2.installedByName).toBeTruthy();
  });
});

describe('ticket history insights', () => {
  it('lists the last tickets of the same CI (also as additional CI), contact and company', async () => {
    const dev = await ci('HIST-PC');
    const person = await makeContact(admin, companyId, 'Hist', 'Person');
    const older = (await admin.post('/api/v1/tickets', { title: 'Older on PC', companyId, additionalCiIds: [dev.id], additionalContactIds: [person.id] })).body;
    const current = (await admin.post('/api/v1/tickets', { title: 'Current', companyId, configurationItemId: dev.id, contactId: person.id })).body;
    const h = (await admin.get(`/api/v1/tickets/${current.id}/history`)).body;
    expect(h.ci.rows.map((r: any) => r.id)).toEqual([older.id]);
    expect(h.contact.rows.map((r: any) => r.id)).toEqual([older.id]);
    expect(h.company.total).toBeGreaterThan(1);
    expect(h.company.rows.length).toBeLessThanOrEqual(5);
    expect(h.company.rows.some((r: any) => r.id === current.id)).toBe(false);
    const none = (await admin.get(`/api/v1/tickets/${older.id}/history`)).body;
    expect(none.ci).toBeNull();
  });
});

describe('snooze', () => {
  it('hides snoozed tickets from working views until the date passes', async () => {
    const t = (await admin.post('/api/v1/tickets', { title: 'Wait for the vendor', companyId })).body;
    const future = new Date(Date.now() + 2 * 86400_000).toISOString();
    const r = await admin.patch(`/api/v1/tickets/${t.id}`, { snoozedUntil: future });
    expect(new Date(r.body.snoozedUntil).getTime()).toBe(new Date(future).getTime());
    const ids = async (snoozed: string) => (await admin.get(`/api/v1/tickets?companyId=${companyId}&snoozed=${snoozed}&pageSize=500`)).body.data.map((x: any) => x.id);
    expect(await ids('hide')).not.toContain(t.id);
    expect(await ids('only')).toContain(t.id);
    // Once the date has passed it is back in the queue.
    await admin.patch(`/api/v1/tickets/${t.id}`, { snoozedUntil: new Date(Date.now() - 60_000).toISOString() });
    expect(await ids('hide')).toContain(t.id);
    expect(await ids('only')).not.toContain(t.id);
    const changes = (await admin.get(`/api/v1/tickets/${t.id}/changes`)).body.data.filter((c: any) => c.field === 'snoozedUntil');
    expect(changes.length).toBe(2);
  });
});

describe('problem and incident tickets', () => {
  it('links incidents to a problem, lists them and refuses loops and chains', async () => {
    const problem = (await admin.post('/api/v1/tickets', { title: 'Mail server outage (problem)', companyId })).body;
    const a = (await admin.post('/api/v1/tickets', { title: 'Cannot send mail', companyId })).body;
    const b = (await admin.post('/api/v1/tickets', { title: 'Outlook disconnected', companyId: otherCompanyId })).body;
    expect((await admin.patch(`/api/v1/tickets/${a.id}`, { problemTicketId: problem.id })).status).toBe(200);
    expect((await admin.patch(`/api/v1/tickets/${b.id}`, { problemTicketId: problem.id })).status).toBe(200);

    const p = (await admin.get(`/api/v1/tickets/${problem.id}`)).body;
    expect(p.incidents.map((i: any) => i.id).sort()).toEqual([a.id, b.id].sort());
    expect((await admin.get(`/api/v1/tickets/${a.id}`)).body.problem).toMatchObject({ id: problem.id, ticketNumber: problem.ticketNumber });

    expect((await admin.patch(`/api/v1/tickets/${problem.id}`, { problemTicketId: problem.id })).status).toBe(400);
    const c = (await admin.post('/api/v1/tickets', { title: 'Another', companyId })).body;
    expect((await admin.patch(`/api/v1/tickets/${c.id}`, { problemTicketId: a.id })).status).toBe(400); // a is an incident
    expect((await admin.patch(`/api/v1/tickets/${problem.id}`, { problemTicketId: c.id })).status).toBe(400); // problem has incidents

    const changes = (await admin.get(`/api/v1/tickets/${a.id}/changes`)).body.data.find((r: any) => r.field === 'problemTicketId');
    expect(changes.newValue).toContain(problem.ticketNumber);
    expect((await admin.patch(`/api/v1/tickets/${a.id}`, { problemTicketId: null })).status).toBe(200);
  });
});

describe('copy ticket and hygiene filters', () => {
  it('copies a ticket with its CIs and contacts and links both as related', async () => {
    const dev = await ci('COPY-PC');
    const extra = await ci('COPY-PC2');
    const person = await makeContact(admin, companyId, 'Copy', 'Person');
    const src = (await admin.post('/api/v1/tickets', { title: 'Onboard new starter', companyId, configurationItemId: dev.id, additionalCiIds: [extra.id], additionalContactIds: [person.id], tags: ['onboarding'] })).body;
    await admin.post(`/api/v1/tickets/${src.id}/notes`, { body: 'Original note', visibility: 'internal' });
    const r = await admin.post(`/api/v1/tickets/${src.id}/copy`, {});
    expect(r.status).toBe(201);
    expect(r.body.id).not.toBe(src.id);
    expect(r.body).toMatchObject({ title: 'Onboard new starter', companyId, configurationItemId: dev.id, tags: ['onboarding'] });
    const copy = (await admin.get(`/api/v1/tickets/${r.body.id}`)).body;
    expect(copy.additionalCis.map((c: any) => c.id)).toEqual([extra.id]);
    expect(copy.additionalContacts.map((c: any) => c.id)).toEqual([person.id]);
    const notes = (await admin.get(`/api/v1/tickets/${r.body.id}/timeline`)).body.data.filter((i: any) => i.kind === 'note');
    expect(notes).toHaveLength(0);
    const rel = (await admin.get(`/api/v1/tickets/${r.body.id}/relations`)).body.data;
    expect(rel.length).toBe(1);
  });

  it('finds stale tickets and tickets without an issue type', async () => {
    const t = (await admin.post('/api/v1/tickets', { title: 'Forgotten one', companyId })).body;
    const { schema } = await import('../src/db/client.js');
    const { eq } = await import('drizzle-orm');
    await ctx.db.update(schema.tickets).set({ lastActivityAt: new Date(Date.now() - 10 * 86400_000) }).where(eq(schema.tickets.id, t.id));
    const stale = (await admin.get(`/api/v1/tickets?companyId=${companyId}&staleDays=7&pageSize=500`)).body.data.map((x: any) => x.id);
    expect(stale).toContain(t.id);
    const fresh = (await admin.get(`/api/v1/tickets?companyId=${companyId}&staleDays=30&pageSize=500`)).body.data.map((x: any) => x.id);
    expect(fresh).not.toContain(t.id);
    const noIssue = (await admin.get(`/api/v1/tickets?companyId=${companyId}&issueTypeId=none&pageSize=500`)).body.data;
    expect(noIssue.every((x: any) => x.issueTypeName === null)).toBe(true);
    expect(noIssue.map((x: any) => x.id)).toContain(t.id);
  });
});

describe('notify resources on note', () => {
  it('notifies secondary resources about new notes only when the ticket asks for it', async () => {
    const helper = await userClient(ctx, 'technician');
    const t = (await admin.post('/api/v1/tickets', { title: 'Team ticket', companyId, secondaryResources: [{ userId: helper.userId }] })).body;
    const count = async () => (await helper.get('/api/v1/notifications')).body.data.filter((n: any) => n.entityId === t.id).length;
    await admin.post(`/api/v1/tickets/${t.id}/notes`, { body: 'First note', visibility: 'internal' });
    expect(await count()).toBe(0);
    await admin.patch(`/api/v1/tickets/${t.id}`, { notifyResourcesOnNote: true });
    await admin.post(`/api/v1/tickets/${t.id}/notes`, { body: 'Second note', visibility: 'internal' });
    expect(await count()).toBe(1);
  });
});
