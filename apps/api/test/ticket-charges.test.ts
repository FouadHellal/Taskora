import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '../src/db/client.js';
import { createTestApp, makeCompany, userClient, type Client, type TestContext } from './helpers.js';

let ctx: TestContext;
let admin: Client & { userId: number };
let readOnly: Client & { userId: number };
let ticketId: number;

beforeAll(async () => {
  ctx = await createTestApp();
  admin = await userClient(ctx, 'administrator');
  readOnly = await userClient(ctx, 'read_only');
  const co = await makeCompany(admin, 'Charges Client');
  ticketId = (await admin.post('/api/v1/tickets', { title: 'Replace switch', companyId: co.id })).body.id;
});
afterAll(async () => ctx.close());

describe('ticket charges & expenses', () => {
  it('adds charges, totals them and logs them', async () => {
    const a = await admin.post(`/api/v1/tickets/${ticketId}/charges`, { description: 'Switch 8-port PoE', quantity: 1, unitPrice: 149.9, unitCost: 110 });
    expect(a.status).toBe(201);
    expect(a.body.chargedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await admin.post(`/api/v1/tickets/${ticketId}/charges`, { description: 'Patch cables', quantity: 4, unitPrice: 5 });
    await admin.post(`/api/v1/tickets/${ticketId}/charges`, { description: 'Travel (goodwill)', quantity: 1, unitPrice: 30, billable: false });
    const list = (await admin.get(`/api/v1/tickets/${ticketId}/charges`)).body;
    expect(list.data).toHaveLength(3);
    expect(list.totals).toEqual({ all: 199.9, billable: 169.9 });
    const changes = (await admin.get(`/api/v1/tickets/${ticketId}/changes`)).body.data.filter((r: any) => r.field === 'charges');
    expect(changes).toHaveLength(3);
    const timeline = (await admin.get(`/api/v1/tickets/${ticketId}/timeline`)).body.data;
    expect(timeline.filter((i: any) => i.kind === 'event' && i.event.type === 'charge_added')).toHaveLength(3);
  });

  it('validates input and permissions', async () => {
    expect((await admin.post(`/api/v1/tickets/${ticketId}/charges`, { description: '', unitPrice: 5 })).status).toBe(400);
    expect((await admin.post(`/api/v1/tickets/${ticketId}/charges`, { description: 'Bad qty', quantity: 0 })).status).toBe(400);
    expect((await readOnly.post(`/api/v1/tickets/${ticketId}/charges`, { description: 'Nope', unitPrice: 1 })).status).toBe(403);
  });

  it('edits and deletes a charge, but not once it is invoiced', async () => {
    const c = (await admin.post(`/api/v1/tickets/${ticketId}/charges`, { description: 'Licence', quantity: 1, unitPrice: 50 })).body;
    const e = await admin.patch(`/api/v1/tickets/${ticketId}/charges/${c.id}`, { quantity: 2 });
    expect(e.body).toMatchObject({ quantity: 2, unitPrice: 50, description: 'Licence' });
    expect((await admin.delete(`/api/v1/tickets/${ticketId}/charges/${c.id}`)).status).toBe(200);

    const d = (await admin.post(`/api/v1/tickets/${ticketId}/charges`, { description: 'Invoiced part', unitPrice: 10 })).body;
    const [tk] = await ctx.db.select({ companyId: schema.tickets.companyId }).from(schema.tickets).where(eq(schema.tickets.id, ticketId));
    const [inv] = await ctx.db
      .insert(schema.invoices)
      .values({ invoiceNumber: 'INV-TEST-1', companyId: tk!.companyId, periodStart: '2026-11-01', periodEnd: '2026-11-30' })
      .returning({ id: schema.invoices.id });
    await ctx.db.update(schema.ticketCharges).set({ invoiceId: inv!.id }).where(eq(schema.ticketCharges.id, d.id));
    expect((await admin.patch(`/api/v1/tickets/${ticketId}/charges/${d.id}`, { quantity: 3 })).status).toBe(400);
    expect((await admin.delete(`/api/v1/tickets/${ticketId}/charges/${d.id}`)).status).toBe(400);
    expect((await admin.delete(`/api/v1/tickets/${ticketId}/charges/999999`)).status).toBe(404);
  });
});

describe('ticket charges on invoices', () => {
  it('bills billable charges with the expenses and releases them when the line is removed', async () => {
    const co = await makeCompany(admin, 'Invoice Charges Client');
    const t = (await admin.post('/api/v1/tickets', { title: 'New firewall', companyId: co.id })).body;
    await admin.post(`/api/v1/tickets/${t.id}/charges`, { description: 'Firewall appliance', quantity: 1, unitPrice: 899, chargedOn: '2026-11-10' });
    await admin.post(`/api/v1/tickets/${t.id}/charges`, { description: 'Free cable', quantity: 1, unitPrice: 0, billable: false, chargedOn: '2026-11-10' });
    const inv = await admin.post('/api/v1/invoices/draft', { companyId: co.id, periodStart: '2026-11-01', periodEnd: '2026-11-30', includeTime: false, includeRecurring: false });
    expect(inv.status).toBe(201);
    const line = inv.body.lines.find((l: any) => l.ticketChargeId);
    expect(line).toMatchObject({ amount: 899, quantity: 1, ticketId: t.id });
    expect(line.description).toContain('Firewall appliance');
    expect(inv.body.lines.some((l: any) => String(l.description).includes('Free cable'))).toBe(false);
    let charges = (await admin.get(`/api/v1/tickets/${t.id}/charges`)).body.data;
    expect(charges.find((c: any) => c.description === 'Firewall appliance').invoiceId).toBe(inv.body.id);

    await admin.delete(`/api/v1/invoices/${inv.body.id}/lines/${line.id}`);
    charges = (await admin.get(`/api/v1/tickets/${t.id}/charges`)).body.data;
    expect(charges.find((c: any) => c.description === 'Firewall appliance').invoiceId).toBeNull();
  });
});
