import { describe, expect, it } from 'vitest';
import { qs } from '../api';
import { fullName, hours, initials, pluralize } from '../utils';
import { formatMinutes, formatNumber } from '@taskora/shared';

describe('qs', () => {
  it('skips empty values and joins arrays', () => {
    expect(qs({ a: 1, b: '', c: null, d: undefined, e: [1, 2], f: [] })).toBe('?a=1&e=1%2C2');
    expect(qs()).toBe('');
  });
});

describe('formatting helpers', () => {
  it('formats names, initials and hours', () => {
    expect(fullName({ firstName: 'Emma', lastName: 'Smith' })).toBe('Emma Smith');
    expect(initials('Emma Smith')).toBe('ES');
    expect(hours(90)).toBe('1.50');
    expect(pluralize(1, 'ticket')).toBe('1 ticket');
    expect(pluralize(3, 'ticket')).toBe('3 tickets');
  });

  it('formats durations and record numbers', () => {
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(150)).toBe('2h 30m');
    expect(formatNumber('TKA-', 142)).toBe('TKA-000142');
  });
});

describe('Autotask-style timestamps', () => {
  it('formats the age with two units', async () => {
    const { fmtAge } = await import('../utils');
    const now = new Date('2026-11-27T12:00:00Z').getTime();
    expect(fmtAge(new Date(now - 30_000), now)).toBe('just now');
    expect(fmtAge(new Date(now - 42 * 60_000), now)).toBe('42m ago');
    expect(fmtAge(new Date(now - (2 * 60 + 5) * 60_000), now)).toBe('2h 5m ago');
    expect(fmtAge(new Date(now - (4 * 1440 + 3 * 60) * 60_000), now)).toBe('4d 3h ago');
    expect(fmtAge(new Date(now + 90 * 60_000), now)).toBe('in 1h 30m');
  });
  it('shows dd/mm/yyyy, 12-hour time and the age', async () => {
    const { fmtStamp } = await import('../utils');
    expect(fmtStamp(new Date(2026, 10, 27, 11, 18))).toMatch(/^27\/11\/2026 11:18 AM \(.+\)$/);
    expect(fmtStamp(null)).toBe('—');
  });
});
