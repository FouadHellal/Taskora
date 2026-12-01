import { sql } from 'drizzle-orm';
import { formatNumber } from '@taskora/shared';
import type { Tx } from '../db/client.js';
import * as s from '../db/schema/index.js';
import { nextSequence } from './query.js';
import type { SystemSettings } from './settings.js';

/** Dated numbers: T + YYYYMMDD + '.' + per-day counter (T20261127.0042). */
export const DATED_TICKET_RE = /T\d{8}\.\d{4,}/i;

const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Calendar day (YYYYMMDD) of `now` in the organization's time zone. */
export function ticketDay(now: Date, timezone: string): string {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  }
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}${get('month')}${get('day')}`;
}

export function formatDatedNumber(day: string, counter: number): string {
  return `T${day}.${String(counter).padStart(4, '0')}`;
}

/** Allocates the next ticket number in the format chosen in the settings. Existing numbers never change. */
export async function nextTicketNumber(db: Tx, settings: Pick<SystemSettings, 'ticketPrefix' | 'ticketNumberFormat' | 'timezone'>, now = new Date()): Promise<string> {
  if (settings.ticketNumberFormat === 'dated') {
    const day = ticketDay(now, settings.timezone);
    return formatDatedNumber(day, await nextSequence(db, `ticket:${day}`));
  }
  return formatNumber(settings.ticketPrefix, await nextSequence(db, 'ticket'));
}

/** Matches a ticket number in either format (prefix + digits, or dated) inside free text such as an e-mail subject. */
export function ticketNumberInText(text: string, prefix: string): string | null {
  const re = new RegExp(`\\[?(${escape(prefix)}\\d{4,}|T\\d{8}\\.\\d{4,})\\]?`, 'i');
  return text.match(re)?.[1]?.toUpperCase() ?? null;
}

/**
 * After importing a ticket with its own number, moves the matching counter past it so new
 * numbers never collide (works for both formats).
 */
export async function bumpTicketCounter(db: Tx, ticketNumber: string, prefix: string): Promise<void> {
  const seq = ticketNumber.match(new RegExp(`^${escape(prefix)}0*(\\d+)$`, 'i'));
  const dated = ticketNumber.match(/^T(\d{8})\.0*(\d+)$/i);
  const [name, value] = seq ? ['ticket', Number(seq[1])] : dated ? [`ticket:${dated[1]}`, Number(dated[2])] : [null, 0];
  if (!name) return;
  await db.execute(sql`insert into sequences (name, value) values (${name}, ${value}) on conflict (name) do update set value = greatest(sequences.value, excluded.value)`);
}

/** Finds a ticket id by its number (case-insensitive, either format). */
export async function ticketIdByNumber(db: Tx, ticketNumber: string): Promise<number | null> {
  const [row] = await db
    .select({ id: s.tickets.id })
    .from(s.tickets)
    .where(sql`upper(${s.tickets.ticketNumber}) = ${ticketNumber.trim().toUpperCase()}`);
  return row?.id ?? null;
}
