import type { FastifyInstance, FastifyRequest } from 'fastify';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Permission } from '@taskora/shared';
import * as s from '../../db/schema/index.js';
import { audit } from '../../lib/audit.js';
import { can, currentUser } from '../../lib/context.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';

/**
 * Notes and to-dos on companies, contacts and configuration items
 * (tickets keep their own notes):
 *   GET/POST   /records/:entity/:id/notes        PATCH/DELETE /records/:entity/:id/notes/:noteId
 *   GET/POST   /records/:entity/:id/todos        PATCH/DELETE /records/:entity/:id/todos/:todoId
 *   GET        /todos/mine                       open to-dos assigned to me
 */
const ENTITIES = {
  company: { table: s.companies, read: 'companies.read', write: 'companies.write' },
  contact: { table: s.contacts, read: 'companies.read', write: 'companies.write' },
  ci: { table: s.configurationItems, read: 'cis.read', write: 'cis.write' },
} as const satisfies Record<string, { table: { id: unknown }; read: Permission; write: Permission }>;
type Entity = keyof typeof ENTITIES;

const noteSchema = z.object({
  body: z.string().trim().min(1, 'Write something first').max(50000),
  visibility: z.enum(['internal', 'all_staff']).default('internal'),
});
const todoSchema = z.object({
  title: z.string().trim().min(1, 'Required').max(500),
  dueAt: z.string().datetime({ offset: true }).nullish().or(z.literal('')).transform((v) => (v ? new Date(v) : null)),
  assignedUserId: z.coerce.number().int().positive().nullish(),
  done: z.boolean().optional(),
});

const userName = sql<string | null>`${s.users.firstName} || ' ' || ${s.users.lastName}`;

export async function recordRoutes(app: FastifyInstance) {
  /** Checks the entity type, the permission and that the record exists. */
  const target = async (req: FastifyRequest, write: boolean) => {
    const p = req.params as { entity: string; id: string };
    if (!(p.entity in ENTITIES)) throw notFound('Record type');
    const entity = p.entity as Entity;
    const def = ENTITIES[entity];
    if (!can(req, write ? def.write : def.read)) throw forbidden();
    const id = Number(p.id);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid id');
    const [row] = await app.db.select({ id: def.table.id }).from(def.table).where(eq(def.table.id, id));
    if (!row) throw notFound('Record');
    return { entity, id };
  };

  /* ------------------------------------------------------------------ notes */

  app.get('/records/:entity/:id/notes', async (req) => {
    const { entity, id } = await target(req, false);
    const data = await app.db
      .select({ note: s.entityNotes, userName })
      .from(s.entityNotes)
      .leftJoin(s.users, eq(s.users.id, s.entityNotes.userId))
      .where(and(eq(s.entityNotes.entityType, entity), eq(s.entityNotes.entityId, id)))
      .orderBy(desc(s.entityNotes.createdAt));
    return { data: data.map(({ note, userName: n }) => ({ ...note, userName: n })) };
  });

  app.post('/records/:entity/:id/notes', async (req, reply) => {
    const { entity, id } = await target(req, true);
    const input = noteSchema.parse(req.body);
    const me = currentUser(req);
    const [row] = await app.db.insert(s.entityNotes).values({ ...input, entityType: entity, entityId: id, userId: me.id }).returning();
    await audit(app.db, req, { action: 'create', entityType: `${entity}_note`, entityId: row!.id, summary: input.body.slice(0, 80) });
    return reply.status(201).send(row);
  });

  const ownNote = async (req: FastifyRequest) => {
    const { entity, id } = await target(req, true);
    const noteId = Number((req.params as { noteId: string }).noteId);
    const [note] = await app.db
      .select()
      .from(s.entityNotes)
      .where(and(eq(s.entityNotes.id, noteId), eq(s.entityNotes.entityType, entity), eq(s.entityNotes.entityId, id)));
    if (!note) throw notFound('Note');
    if (note.userId !== currentUser(req).id && !can(req, 'settings.manage')) throw forbidden('Only the author can change this note');
    return note;
  };

  app.patch('/records/:entity/:id/notes/:noteId', async (req) => {
    const note = await ownNote(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const input = noteSchema.partial().parse(body);
    const patch = Object.fromEntries(Object.entries(input).filter(([k]) => k in body));
    const [row] = await app.db.update(s.entityNotes).set({ ...patch, updatedAt: new Date() }).where(eq(s.entityNotes.id, note.id)).returning();
    return row;
  });

  app.delete('/records/:entity/:id/notes/:noteId', async (req) => {
    const note = await ownNote(req);
    await app.db.delete(s.entityNotes).where(eq(s.entityNotes.id, note.id));
    await audit(app.db, req, { action: 'delete', entityType: 'entity_note', entityId: note.id, summary: note.body.slice(0, 80) });
    return { ok: true };
  });

  /* ------------------------------------------------------------------ to-dos */

  const todoRows = (where: ReturnType<typeof and>) =>
    app.db
      .select({ todo: s.toDos, assigneeName: userName })
      .from(s.toDos)
      .leftJoin(s.users, eq(s.users.id, s.toDos.assignedUserId))
      .where(where)
      .orderBy(sql`${s.toDos.doneAt} is not null`, asc(s.toDos.dueAt), asc(s.toDos.id))
      .then((rows) => rows.map(({ todo, assigneeName }) => ({ ...todo, assigneeName })));

  app.get('/records/:entity/:id/todos', async (req) => {
    const { entity, id } = await target(req, false);
    return { data: await todoRows(and(eq(s.toDos.entityType, entity), eq(s.toDos.entityId, id))) };
  });

  app.post('/records/:entity/:id/todos', async (req, reply) => {
    const { entity, id } = await target(req, true);
    const { done, ...input } = todoSchema.parse(req.body);
    const me = currentUser(req);
    const [row] = await app.db
      .insert(s.toDos)
      .values({ ...input, assignedUserId: input.assignedUserId ?? me.id, entityType: entity, entityId: id, createdById: me.id, doneAt: done ? new Date() : null })
      .returning();
    await audit(app.db, req, { action: 'create', entityType: 'to_do', entityId: row!.id, summary: row!.title });
    return reply.status(201).send(row);
  });

  const findTodo = async (req: FastifyRequest) => {
    const { entity, id } = await target(req, true);
    const todoId = Number((req.params as { todoId: string }).todoId);
    const [todo] = await app.db.select().from(s.toDos).where(and(eq(s.toDos.id, todoId), eq(s.toDos.entityType, entity), eq(s.toDos.entityId, id)));
    if (!todo) throw notFound('To-do');
    return todo;
  };

  app.patch('/records/:entity/:id/todos/:todoId', async (req) => {
    const todo = await findTodo(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { done, ...input } = todoSchema.partial().parse(body);
    const patch: Record<string, unknown> = Object.fromEntries(Object.entries(input).filter(([k]) => k in body));
    if (done !== undefined) patch.doneAt = done ? (todo.doneAt ?? new Date()) : null;
    const [row] = await app.db.update(s.toDos).set({ ...patch, updatedAt: new Date() }).where(eq(s.toDos.id, todo.id)).returning();
    return row;
  });

  app.delete('/records/:entity/:id/todos/:todoId', async (req) => {
    const todo = await findTodo(req);
    await app.db.delete(s.toDos).where(eq(s.toDos.id, todo.id));
    await audit(app.db, req, { action: 'delete', entityType: 'to_do', entityId: todo.id, summary: todo.title });
    return { ok: true };
  });

  /** Open to-dos assigned to me, with the record they belong to. */
  app.get('/todos/mine', async (req) => {
    const me = currentUser(req);
    const rows = await todoRows(and(eq(s.toDos.assignedUserId, me.id), isNull(s.toDos.doneAt)));
    const label = async (entity: string, id: number) => {
      if (entity === 'company') return (await app.db.select({ n: s.companies.name }).from(s.companies).where(eq(s.companies.id, id)))[0]?.n;
      if (entity === 'contact') return (await app.db.select({ n: sql<string>`${s.contacts.firstName} || ' ' || ${s.contacts.lastName}` }).from(s.contacts).where(eq(s.contacts.id, id)))[0]?.n;
      return (await app.db.select({ n: s.configurationItems.name }).from(s.configurationItems).where(eq(s.configurationItems.id, id)))[0]?.n;
    };
    return { data: await Promise.all(rows.map(async (r) => ({ ...r, recordName: (await label(r.entityType, r.entityId)) ?? null }))) };
  });
}
