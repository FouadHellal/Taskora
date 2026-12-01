import type { FastifyInstance } from 'fastify';
import { and, desc, eq, ne, or, sql, type SQL } from 'drizzle-orm';
import * as s from '../../db/schema/index.js';
import { idOf } from '../../lib/params.js';
import { getTicketRow } from './service.js';

/**
 * GET /tickets/:id/history: the last 5 other tickets of the same primary CI,
 * the same contact and the same company (Autotask "Insights"), with totals.
 * CI and contact matches include tickets where they are additional links.
 */
export async function ticketHistoryRoutes(app: FastifyInstance) {
  app.get('/tickets/:id/history', { config: { perm: 'tickets.read' } }, async (req) => {
    const id = idOf(req);
    const t = await getTicketRow(app.db, id);

    const recent = async (match: SQL | undefined) => {
      if (!match) return null;
      const where = and(ne(s.tickets.id, id), match);
      const [rows, [count]] = await Promise.all([
        app.db
          .select({
            id: s.tickets.id,
            ticketNumber: s.tickets.ticketNumber,
            title: s.tickets.title,
            createdAt: s.tickets.createdAt,
            statusName: s.ticketStatuses.name,
            statusColor: s.ticketStatuses.color,
            statusCategory: s.ticketStatuses.category,
          })
          .from(s.tickets)
          .innerJoin(s.ticketStatuses, eq(s.ticketStatuses.id, s.tickets.statusId))
          .where(where)
          .orderBy(desc(s.tickets.createdAt))
          .limit(5),
        app.db.select({ n: sql<number>`count(*)::int` }).from(s.tickets).where(where),
      ]);
      return { total: count?.n ?? 0, rows };
    };

    const [ci, contact, company] = await Promise.all([
      recent(
        t.configurationItemId
          ? or(eq(s.tickets.configurationItemId, t.configurationItemId), sql`exists (select 1 from ticket_cis tc where tc.ticket_id = ${s.tickets.id} and tc.ci_id = ${t.configurationItemId})`)
          : undefined,
      ),
      recent(t.contactId ? or(eq(s.tickets.contactId, t.contactId), sql`exists (select 1 from ticket_contacts tc where tc.ticket_id = ${s.tickets.id} and tc.contact_id = ${t.contactId})`) : undefined),
      recent(eq(s.tickets.companyId, t.companyId)),
    ]);
    return { ci, contact, company };
  });
}
