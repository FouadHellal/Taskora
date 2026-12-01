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
