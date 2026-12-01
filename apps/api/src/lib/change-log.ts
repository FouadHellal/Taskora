import { and, desc, eq, sql } from 'drizzle-orm';
import type { Tx } from '../db/client.js';
import * as s from '../db/schema/index.js';

export type ChangeEntity = 'ticket' | 'company' | 'contact' | 'ci';
export type ChangeSource = 'user' | 'portal' | 'email' | 'automation' | 'integration' | 'import' | 'api';

/** Columns never written to the change log (bookkeeping or secrets). */
const SKIP = new Set([
  'id',
  'createdAt',
  'updatedAt',
  'lastActivityAt',
  'lastActivityById',
  'statusChangedAt',
  'portalPasswordHash',
  'portalResetTokenHash',
  'portalResetExpiresAt',
  'portalLastLoginAt',
  'logoUpdatedAt',
  'lastSeenAt',
]);

/** Stored text form of a value (null for empty). */
export function changeValue(v: unknown): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.length ? JSON.stringify(v) : null;
  if (typeof v === 'object') return Object.keys(v as object).length ? JSON.stringify(v) : null;
  return String(v);
}

/** Field-by-field differences between two versions of a record. */
export function diffRecords(
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  fields?: string[],
): { field: string; oldValue: string | null; newValue: string | null }[] {
  const keys = fields ?? Object.keys(after);
  const out: { field: string; oldValue: string | null; newValue: string | null }[] = [];
  for (const field of keys) {
    if (SKIP.has(field)) continue;
    const oldValue = before ? changeValue(before[field]) : null;
    const newValue = changeValue(after[field]);
    if (oldValue !== newValue) out.push({ field, oldValue, newValue });
  }
  return out;
}

/**
 * Writes the changed fields of a create (before = null) or update to `change_logs`.
 * Returns how many rows were written.
 */
export async function recordChanges(
  db: Tx,
  opts: {
    entityType: ChangeEntity;
    entityId: number;
    before: Record<string, unknown> | null;
    after: Record<string, unknown>;
    fields?: string[];
    userId: number | null;
    source?: ChangeSource;
    at?: Date;
  },
): Promise<number> {
  const rows = await withLabels(db, diffRecords(opts.before, opts.after, opts.fields));
  if (!rows.length) return 0;
  await db.insert(s.changeLogs).values(
    rows.map((r) => ({
      entityType: opts.entityType,
      entityId: opts.entityId,
      field: r.field,
      oldValue: r.oldValue,
      newValue: r.newValue,
      changedById: opts.userId,
      changedAt: opts.at ?? new Date(),
      source: opts.source ?? 'user',
    })),
  );
  return rows.length;
}

/** Lookup columns stored by name (not id) so the history stays readable after renames or deletes. */
const LABELS: Record<string, (db: Tx, id: number) => Promise<string | undefined>> = {
  statusId: async (db, id) => (await db.select({ n: s.ticketStatuses.name }).from(s.ticketStatuses).where(eq(s.ticketStatuses.id, id)))[0]?.n,
  priorityId: async (db, id) => (await db.select({ n: s.ticketPriorities.name }).from(s.ticketPriorities).where(eq(s.ticketPriorities.id, id)))[0]?.n,
  queueId: async (db, id) => (await db.select({ n: s.queues.name }).from(s.queues).where(eq(s.queues.id, id)))[0]?.n,
  ticketTypeId: async (db, id) => (await db.select({ n: s.ticketTypes.name }).from(s.ticketTypes).where(eq(s.ticketTypes.id, id)))[0]?.n,
  issueTypeId: async (db, id) => (await db.select({ n: s.issueTypes.name }).from(s.issueTypes).where(eq(s.issueTypes.id, id)))[0]?.n,
  subIssueTypeId: async (db, id) => (await db.select({ n: s.subIssueTypes.name }).from(s.subIssueTypes).where(eq(s.subIssueTypes.id, id)))[0]?.n,
  sourceId: async (db, id) => (await db.select({ n: s.ticketSources.name }).from(s.ticketSources).where(eq(s.ticketSources.id, id)))[0]?.n,
  slaId: async (db, id) => (await db.select({ n: s.slaPolicies.name }).from(s.slaPolicies).where(eq(s.slaPolicies.id, id)))[0]?.n,
  ciTypeId: async (db, id) => (await db.select({ n: s.ciTypes.name }).from(s.ciTypes).where(eq(s.ciTypes.id, id)))[0]?.n,
  workTypeId: async (db, id) => (await db.select({ n: s.workTypes.name }).from(s.workTypes).where(eq(s.workTypes.id, id)))[0]?.n,
  primaryResourceRoleId: async (db, id) => (await db.select({ n: s.resourceRoles.name }).from(s.resourceRoles).where(eq(s.resourceRoles.id, id)))[0]?.n,
  companyId: async (db, id) => (await db.select({ n: s.companies.name }).from(s.companies).where(eq(s.companies.id, id)))[0]?.n,
  parentCompanyId: async (db, id) => (await db.select({ n: s.companies.name }).from(s.companies).where(eq(s.companies.id, id)))[0]?.n,
  vendorCompanyId: async (db, id) => (await db.select({ n: s.companies.name }).from(s.companies).where(eq(s.companies.id, id)))[0]?.n,
  locationId: async (db, id) => (await db.select({ n: s.locations.name }).from(s.locations).where(eq(s.locations.id, id)))[0]?.n,
  contractId: async (db, id) => (await db.select({ n: s.contracts.name }).from(s.contracts).where(eq(s.contracts.id, id)))[0]?.n,
  configurationItemId: async (db, id) =>
    (await db.select({ n: sql<string>`${s.configurationItems.ciNumber} || ' ' || ${s.configurationItems.name}` }).from(s.configurationItems).where(eq(s.configurationItems.id, id)))[0]?.n,
};
for (const k of ['problemTicketId', 'mergedIntoId']) {
  LABELS[k] = async (db, id) => (await db.select({ n: sql<string>`${s.tickets.ticketNumber} || ' ' || ${s.tickets.title}` }).from(s.tickets).where(eq(s.tickets.id, id)))[0]?.n;
}
for (const k of ['contactId', 'primaryContactId', 'billingContactId']) {
  LABELS[k] = async (db, id) =>
    (await db.select({ n: sql<string>`${s.contacts.firstName} || ' ' || ${s.contacts.lastName}` }).from(s.contacts).where(eq(s.contacts.id, id)))[0]?.n;
}
for (const k of ['assignedUserId', 'accountManagerId', 'installedById']) {
  LABELS[k] = async (db, id) => (await db.select({ n: sql<string>`${s.users.firstName} || ' ' || ${s.users.lastName}` }).from(s.users).where(eq(s.users.id, id)))[0]?.n;
}

/** Replaces lookup ids by their names in a diff (unknown ids keep the number). */
async function withLabels(db: Tx, rows: { field: string; oldValue: string | null; newValue: string | null }[]) {
  for (const r of rows) {
    const label = LABELS[r.field];
    if (!label) continue;
    if (r.oldValue && /^\d+$/.test(r.oldValue)) r.oldValue = (await label(db, Number(r.oldValue))) ?? r.oldValue;
    if (r.newValue && /^\d+$/.test(r.newValue)) r.newValue = (await label(db, Number(r.newValue))) ?? r.newValue;
  }
  return rows;
}

/** Logs the creation of a record as one row (field '_created', new value = its label). */
export async function recordCreated(
  db: Tx,
  opts: { entityType: ChangeEntity; entityId: number; label: string; userId: number | null; source?: ChangeSource; at?: Date },
): Promise<void> {
  await db.insert(s.changeLogs).values({
    entityType: opts.entityType,
    entityId: opts.entityId,
    field: '_created',
    newValue: opts.label,
    changedById: opts.userId,
    changedAt: opts.at ?? new Date(),
    source: opts.source ?? 'user',
  });
}

/** Logs one relation change, e.g. an additional contact added to a ticket. */
export async function recordRelationChange(
  db: Tx,
  opts: { entityType: ChangeEntity; entityId: number; field: string; added?: string | null; removed?: string | null; userId: number | null; source?: ChangeSource },
): Promise<void> {
  await db.insert(s.changeLogs).values({
    entityType: opts.entityType,
    entityId: opts.entityId,
    field: opts.field,
    oldValue: opts.removed ?? null,
    newValue: opts.added ?? null,
    changedById: opts.userId,
    source: opts.source ?? 'user',
  });
}

export async function listChanges(db: Tx, entityType: ChangeEntity, entityId: number, limit = 500) {
  return db
    .select({
      id: s.changeLogs.id,
      field: s.changeLogs.field,
      oldValue: s.changeLogs.oldValue,
      newValue: s.changeLogs.newValue,
      changedAt: s.changeLogs.changedAt,
      source: s.changeLogs.source,
      changedById: s.changeLogs.changedById,
      changedByName: sql<string | null>`${s.users.firstName} || ' ' || ${s.users.lastName}`,
    })
    .from(s.changeLogs)
    .leftJoin(s.users, eq(s.users.id, s.changeLogs.changedById))
    .where(and(eq(s.changeLogs.entityType, entityType), eq(s.changeLogs.entityId, entityId)))
    .orderBy(desc(s.changeLogs.changedAt), desc(s.changeLogs.id))
    .limit(limit);
}
