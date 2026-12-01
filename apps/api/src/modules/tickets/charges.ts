import type { FastifyInstance } from 'fastify';
import { and, asc, eq, sql } from 'drizzle-orm';
import { ticketChargeSchema } from '@taskora/shared';
import * as s from '../../db/schema/index.js';
import { audit } from '../../lib/audit.js';
import { recordRelationChange } from '../../lib/change-log.js';
import { currentUser } from '../../lib/context.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { idOf } from '../../lib/params.js';
import { getTicketRow } from './service.js';

const today = () => new Date().toISOString().slice(0, 10);
const label = (c: { description: string; quantity: number; unitPrice: number }) => `${c.quantity} × ${c.description} @ ${c.unitPrice}`;

/**
 * Charges & expenses of a ticket (parts, licences, travel…).
 * GET/POST /tickets/:id/charges, PATCH/DELETE /tickets/:id/charges/:chargeId.
 * Invoiced charges can no longer be changed or removed.
 */
export async function ticketChargeRoutes(app: FastifyInstance) {
  const list = (ticketId: number) =>
    app.db
      .select({
        charge: s.ticketCharges,
        productName: s.products.name,
        createdByName: sql<string | null>`${s.users.firstName} || ' ' || ${s.users.lastName}`,
      })
      .from(s.ticketCharges)
      .leftJoin(s.products, eq(s.products.id, s.ticketCharges.productId))
      .leftJoin(s.users, eq(s.users.id, s.ticketCharges.createdById))
      .where(eq(s.ticketCharges.ticketId, ticketId))
      .orderBy(asc(s.ticketCharges.chargedOn), asc(s.ticketCharges.id))
      .then((rows) => rows.map(({ charge, ...names }) => ({ ...charge, ...names, total: Math.round(charge.quantity * charge.unitPrice * 100) / 100 })));

  app.get('/tickets/:id/charges', { config: { perm: 'tickets.read' } }, async (req) => {
    const id = idOf(req);
    await getTicketRow(app.db, id);
    const data = await list(id);
    const sum = (rows: typeof data) => Math.round(rows.reduce((n, r) => n + r.total, 0) * 100) / 100;
    return { data, totals: { all: sum(data), billable: sum(data.filter((r) => r.billable)) } };
  });

  app.post('/tickets/:id/charges', { config: { perm: 'tickets.write' } }, async (req, reply) => {
    const id = idOf(req);
    const me = currentUser(req);
    const input = ticketChargeSchema.parse(req.body);
    const row = await app.db.transaction(async (tx) => {
      await getTicketRow(tx, id);
      const [c] = await tx
        .insert(s.ticketCharges)
        .values({ ...input, ticketId: id, chargedOn: input.chargedOn ?? today(), createdById: me.id })
        .returning();
      await recordRelationChange(tx, { entityType: 'ticket', entityId: id, field: 'charges', added: label(c!), userId: me.id });
      await tx.insert(s.ticketEvents).values({ ticketId: id, userId: me.id, type: 'charge_added', data: { description: c!.description, quantity: c!.quantity, unitPrice: c!.unitPrice } });
      await audit(tx, req, { action: 'create', entityType: 'ticket_charge', entityId: c!.id, summary: c!.description });
      return c!;
    });
    return reply.status(201).send(row);
  });

  const editable = async (ticketId: number, chargeId: number) => {
    const [c] = await app.db.select().from(s.ticketCharges).where(and(eq(s.ticketCharges.id, chargeId), eq(s.ticketCharges.ticketId, ticketId)));
    if (!c) throw notFound('Charge');
    if (c.invoiceId) throw badRequest('This charge is already invoiced and can no longer be changed');
    return c;
  };

  app.patch('/tickets/:id/charges/:chargeId', { config: { perm: 'tickets.write' } }, async (req) => {
    const id = idOf(req);
    const chargeId = Number((req.params as { chargeId: string }).chargeId);
    const me = currentUser(req);
    const before = await editable(id, chargeId);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const parsed = ticketChargeSchema.partial().parse(body);
    const patch = Object.fromEntries(Object.entries(parsed).filter(([k]) => k in body));
    return app.db.transaction(async (tx) => {
      const [c] = await tx.update(s.ticketCharges).set({ ...patch, updatedAt: new Date() }).where(eq(s.ticketCharges.id, chargeId)).returning();
      if (label(before) !== label(c!)) await recordRelationChange(tx, { entityType: 'ticket', entityId: id, field: 'charges', removed: label(before), added: label(c!), userId: me.id });
      await audit(tx, req, { action: 'update', entityType: 'ticket_charge', entityId: chargeId, summary: c!.description });
      return c;
    });
  });

  app.delete('/tickets/:id/charges/:chargeId', { config: { perm: 'tickets.write' } }, async (req) => {
    const id = idOf(req);
    const chargeId = Number((req.params as { chargeId: string }).chargeId);
    const me = currentUser(req);
    const before = await editable(id, chargeId);
    await app.db.transaction(async (tx) => {
      await tx.delete(s.ticketCharges).where(eq(s.ticketCharges.id, chargeId));
      await recordRelationChange(tx, { entityType: 'ticket', entityId: id, field: 'charges', removed: label(before), userId: me.id });
      await audit(tx, req, { action: 'delete', entityType: 'ticket_charge', entityId: chargeId, summary: before.description });
    });
    return { ok: true };
  });
}
