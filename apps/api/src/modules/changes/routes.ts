import type { FastifyInstance } from 'fastify';
import type { Permission } from '@taskora/shared';
import { listChanges, type ChangeEntity } from '../../lib/change-log.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { ticketIdByNumber } from '../../lib/ticket-number.js';

/** Change history of tickets, companies, contacts and CIs, plus ticket lookup by number. */
export async function changeRoutes(app: FastifyInstance) {
  const history = (path: string, entity: ChangeEntity, perm: Permission) =>
    app.get(`${path}/:id/changes`, { config: { perm } }, async (req) => {
      const id = Number((req.params as { id: string }).id);
      if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid id');
      return { data: await listChanges(app.db, entity, id) };
    });
  history('/tickets', 'ticket', 'tickets.read');
  history('/companies', 'company', 'companies.read');
  history('/contacts', 'contact', 'companies.read');
  history('/configuration-items', 'ci', 'cis.read');

  /** GET /tickets/lookup?number=T20261127.0042 (or TKA-000142) → { id } */
  app.get('/tickets/lookup', { config: { perm: 'tickets.read' } }, async (req) => {
    const number = String((req.query as { number?: string }).number ?? '').trim();
    if (!number) throw badRequest('Give a ticket number');
    const id = await ticketIdByNumber(app.db, number);
    if (!id) throw notFound('Ticket');
    return { id };
  });
}
