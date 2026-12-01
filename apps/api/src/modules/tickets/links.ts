import type { FastifyInstance } from 'fastify';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '../../db/client.js';
import * as s from '../../db/schema/index.js';
import { audit } from '../../lib/audit.js';
import { recordRelationChange } from '../../lib/change-log.js';
import { currentUser } from '../../lib/context.js';
import { badRequest } from '../../lib/errors.js';
import { idOf } from '../../lib/params.js';
import { getTicketRow } from './service.js';

export const linkIdsSchema = z.array(z.coerce.number().int().positive()).max(100);
export const linkResourcesSchema = z
  .array(z.object({ userId: z.coerce.number().int().positive(), roleId: z.coerce.number().int().positive().nullish() }))
  .max(50);

/** Optional link lists accepted when a ticket is created. */
export const newTicketLinksSchema = z.object({
  additionalContactIds: linkIdsSchema.optional(),
  additionalCiIds: linkIdsSchema.optional(),
  secondaryResources: linkResourcesSchema.optional(),
});

const contactName = sql<string>`${s.contacts.firstName} || ' ' || ${s.contacts.lastName}`;
const userName = sql<string>`${s.users.firstName} || ' ' || ${s.users.lastName}`;

/** Additional contacts, additional CIs and secondary resources of a ticket (primary ones live on the ticket row). */
export async function ticketLinks(db: Tx, ticketId: number) {
  const [contacts, cis, team] = await Promise.all([
    db
      .select({
        id: s.contacts.id,
        name: contactName,
        email: s.contacts.email,
        phone: s.contacts.phone,
        mobile: s.contacts.mobile,
        title: s.contacts.title,
        alertTicketDetail: s.contacts.alertTicketDetail,
      })
      .from(s.ticketContacts)
      .innerJoin(s.contacts, eq(s.contacts.id, s.ticketContacts.contactId))
      .where(eq(s.ticketContacts.ticketId, ticketId))
      .orderBy(asc(s.contacts.firstName), asc(s.contacts.lastName)),
    db
      .select({
        id: s.configurationItems.id,
        name: s.configurationItems.name,
        serialNumber: s.configurationItems.serialNumber,
        ciTypeName: s.ciTypes.name,
        category: s.ciTypes.category,
        lifecycleStatus: s.configurationItems.lifecycleStatus,
      })
      .from(s.ticketCis)
      .innerJoin(s.configurationItems, eq(s.configurationItems.id, s.ticketCis.ciId))
      .leftJoin(s.ciTypes, eq(s.ciTypes.id, s.configurationItems.ciTypeId))
      .where(eq(s.ticketCis.ticketId, ticketId))
      .orderBy(asc(s.configurationItems.name)),
    db
      .select({ userId: s.users.id, name: userName, email: s.users.email, roleId: s.ticketResources.roleId, roleName: s.resourceRoles.name })
      .from(s.ticketResources)
      .innerJoin(s.users, eq(s.users.id, s.ticketResources.userId))
      .leftJoin(s.resourceRoles, eq(s.resourceRoles.id, s.ticketResources.roleId))
      .where(eq(s.ticketResources.ticketId, ticketId))
      .orderBy(asc(s.users.firstName)),
  ]);
  return { additionalContacts: contacts, additionalCis: cis, secondaryResources: team };
}

async function logLinks(tx: Tx, ticketId: number, userId: number, field: string, what: string, added: { name: string }[], removed: { name: string }[]) {
  for (const a of added) await recordRelationChange(tx, { entityType: 'ticket', entityId: ticketId, field, added: a.name, userId });
  for (const r of removed) await recordRelationChange(tx, { entityType: 'ticket', entityId: ticketId, field, removed: r.name, userId });
  if (added.length || removed.length) {
    await tx.insert(s.ticketEvents).values({ ticketId, userId, type: 'links_changed', data: { what, added: added.map((a) => a.name), removed: removed.map((r) => r.name) } });
    await tx.update(s.tickets).set({ lastActivityById: userId, updatedAt: new Date() }).where(eq(s.tickets.id, ticketId));
  }
}

/** Replaces the additional contacts; returns whether anything changed. */
export async function setAdditionalContacts(tx: Tx, ticketId: number, ids: number[], userId: number): Promise<boolean> {
  const t = await getTicketRow(tx, ticketId);
  const list = [...new Set(ids)].filter((c) => c !== t.contactId);
  const found = list.length ? await tx.select({ id: s.contacts.id, companyId: s.contacts.companyId, name: contactName }).from(s.contacts).where(inArray(s.contacts.id, list)) : [];
  if (found.length !== list.length) throw badRequest('One of the contacts does not exist');
  if (found.some((c) => c.companyId !== t.companyId)) throw badRequest('Additional contacts must belong to the ticket company');
  const current = await tx
    .select({ id: s.ticketContacts.contactId, name: contactName })
    .from(s.ticketContacts)
    .innerJoin(s.contacts, eq(s.contacts.id, s.ticketContacts.contactId))
    .where(eq(s.ticketContacts.ticketId, ticketId));
  const added = found.filter((c) => !current.some((x) => x.id === c.id));
  const removed = current.filter((x) => !list.includes(x.id));
  if (removed.length) await tx.delete(s.ticketContacts).where(and(eq(s.ticketContacts.ticketId, ticketId), inArray(s.ticketContacts.contactId, removed.map((r) => r.id))));
  if (added.length) await tx.insert(s.ticketContacts).values(added.map((c) => ({ ticketId, contactId: c.id, addedById: userId })));
  await logLinks(tx, ticketId, userId, 'additionalContacts', 'contact', added, removed);
  return added.length + removed.length > 0;
}

/** Replaces the additional configuration items; returns whether anything changed. */
export async function setAdditionalCis(tx: Tx, ticketId: number, ids: number[], userId: number): Promise<boolean> {
  const t = await getTicketRow(tx, ticketId);
  const list = [...new Set(ids)].filter((c) => c !== t.configurationItemId);
  const found = list.length
    ? await tx
        .select({ id: s.configurationItems.id, companyId: s.configurationItems.companyId, name: s.configurationItems.name })
        .from(s.configurationItems)
        .where(inArray(s.configurationItems.id, list))
    : [];
  if (found.length !== list.length) throw badRequest('One of the configuration items does not exist');
  if (found.some((c) => c.companyId !== t.companyId)) throw badRequest('Additional configuration items must belong to the ticket company');
  const current = await tx
    .select({ id: s.ticketCis.ciId, name: s.configurationItems.name })
    .from(s.ticketCis)
    .innerJoin(s.configurationItems, eq(s.configurationItems.id, s.ticketCis.ciId))
    .where(eq(s.ticketCis.ticketId, ticketId));
  const added = found.filter((c) => !current.some((x) => x.id === c.id));
  const removed = current.filter((x) => !list.includes(x.id));
  if (removed.length) await tx.delete(s.ticketCis).where(and(eq(s.ticketCis.ticketId, ticketId), inArray(s.ticketCis.ciId, removed.map((r) => r.id))));
  if (added.length) await tx.insert(s.ticketCis).values(added.map((c) => ({ ticketId, ciId: c.id, addedById: userId })));
  await logLinks(tx, ticketId, userId, 'additionalCis', 'configuration item', added, removed);
  return added.length + removed.length > 0;
}

/** Replaces the secondary resources (with role); returns whether anything changed. */
export async function setSecondaryResources(tx: Tx, ticketId: number, raw: { userId: number; roleId?: number | null }[], userId: number): Promise<boolean> {
  const t = await getTicketRow(tx, ticketId);
  const byUser = new Map(raw.filter((r) => r.userId !== t.assignedUserId).map((r) => [r.userId, r.roleId ?? null]));
  const userIds = [...byUser.keys()];
  const users = userIds.length ? await tx.select({ id: s.users.id, name: userName }).from(s.users).where(inArray(s.users.id, userIds)) : [];
  if (users.length !== userIds.length) throw badRequest('One of the resources does not exist');
  const roleIds = [...new Set([...byUser.values()].filter((r): r is number => !!r))];
  const roles = roleIds.length ? await tx.select({ id: s.resourceRoles.id, name: s.resourceRoles.name }).from(s.resourceRoles).where(inArray(s.resourceRoles.id, roleIds)) : [];
  if (roles.length !== roleIds.length) throw badRequest('One of the roles does not exist');
  const roleName = new Map(roles.map((r) => [r.id, r.name]));
  const current = await tx
    .select({ id: s.ticketResources.userId, roleId: s.ticketResources.roleId, name: userName })
    .from(s.ticketResources)
    .innerJoin(s.users, eq(s.users.id, s.ticketResources.userId))
    .where(eq(s.ticketResources.ticketId, ticketId));
  const label = (name: string, roleId: number | null) => (roleId && roleName.get(roleId) ? `${name} (${roleName.get(roleId)})` : name);
  const added = users.filter((u) => !current.some((c) => c.id === u.id)).map((u) => ({ id: u.id, name: label(u.name, byUser.get(u.id) ?? null) }));
  const removed = current.filter((c) => !byUser.has(c.id));
  const changedRole = current.filter((c) => byUser.has(c.id) && (byUser.get(c.id) ?? null) !== c.roleId);
  if (removed.length) await tx.delete(s.ticketResources).where(and(eq(s.ticketResources.ticketId, ticketId), inArray(s.ticketResources.userId, removed.map((r) => r.id))));
  if (added.length) await tx.insert(s.ticketResources).values(added.map((u) => ({ ticketId, userId: u.id, roleId: byUser.get(u.id) ?? null })));
  for (const c of changedRole) {
    const roleId = byUser.get(c.id) ?? null;
    await tx.update(s.ticketResources).set({ roleId }).where(and(eq(s.ticketResources.ticketId, ticketId), eq(s.ticketResources.userId, c.id)));
    await recordRelationChange(tx, { entityType: 'ticket', entityId: ticketId, field: 'secondaryResources', removed: c.name, added: label(c.name, roleId), userId });
  }
  await logLinks(tx, ticketId, userId, 'secondaryResources', 'secondary resource', added, removed);
  return added.length + removed.length + changedRole.length > 0;
}

/** Applies the optional link lists of a new ticket (inside the create transaction). */
export async function applyNewTicketLinks(tx: Tx, ticketId: number, links: z.infer<typeof newTicketLinksSchema>, userId: number) {
  if (links.additionalContactIds?.length) await setAdditionalContacts(tx, ticketId, links.additionalContactIds, userId);
  if (links.additionalCiIds?.length) await setAdditionalCis(tx, ticketId, links.additionalCiIds, userId);
  if (links.secondaryResources?.length) await setSecondaryResources(tx, ticketId, links.secondaryResources, userId);
}

/**
 * PUT /tickets/:id/contacts { contactIds }, /cis { ciIds }, /resources { resources: [{ userId, roleId }] }
 * replace the whole list; additions and removals go to the change log and the timeline.
 */
export async function ticketLinkRoutes(app: FastifyInstance) {
  app.get('/tickets/:id/links', { config: { perm: 'tickets.read' } }, async (req) => {
    const id = idOf(req);
    await getTicketRow(app.db, id);
    return ticketLinks(app.db, id);
  });

  const route = (path: string, summary: string, run: (tx: Tx, id: number, body: Record<string, unknown>, userId: number) => Promise<boolean>) =>
    app.put(`/tickets/:id/${path}`, { config: { perm: 'tickets.write' } }, async (req) => {
      const id = idOf(req);
      const me = currentUser(req);
      return app.db.transaction(async (tx) => {
        if (await run(tx, id, (req.body ?? {}) as Record<string, unknown>, me.id)) await audit(tx, req, { action: 'update', entityType: 'ticket', entityId: id, summary });
        return ticketLinks(tx, id);
      });
    });

  route('contacts', 'Additional contacts changed', (tx, id, body, userId) => setAdditionalContacts(tx, id, linkIdsSchema.parse(body.contactIds ?? []), userId));
  route('cis', 'Additional configuration items changed', (tx, id, body, userId) => setAdditionalCis(tx, id, linkIdsSchema.parse(body.ciIds ?? []), userId));
  route('resources', 'Secondary resources changed', (tx, id, body, userId) => setSecondaryResources(tx, id, linkResourcesSchema.parse(body.resources ?? []), userId));
}
