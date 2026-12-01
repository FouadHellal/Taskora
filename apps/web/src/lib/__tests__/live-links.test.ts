import { describe, expect, it } from 'vitest';
import { fillLiveLink } from '../live-links';
import { planState } from '../../components/tickets/sla-timeline';
import { fieldLabel } from '../../components/record/changes-panel';

describe('LiveLinks', () => {
  it('fills placeholders URL-encoded and leaves unknown ones empty', () => {
    expect(fillLiveLink('https://itglue.example/search?q={{companyName}}&t={{ ticketNumber }}&x={{nope}}', { companyName: 'Les Aures & Co', ticketNumber: 'T20261201.0001' })).toBe(
      'https://itglue.example/search?q=Les%20Aures%20%26%20Co&t=T20261201.0001&x=',
    );
  });
  it('refuses anything that is not http(s)', () => {
    expect(fillLiveLink('javascript:alert({{ticketId}})', { ticketId: 1 })).toBeNull();
    expect(fillLiveLink('{{companyName}}', { companyName: 'javascript:alert(1)' })).toBeNull();
  });
});

describe('SLA resolution-plan state', () => {
  const now = new Date('2026-12-01T12:00:00Z').getTime();
  it('is met, late, breached, at risk, pending or paused', () => {
    expect(planState(null, null, false, now)).toBe('none');
    expect(planState('2026-12-01T13:00:00Z', '2026-12-01T11:00:00Z', false, now)).toBe('met');
    expect(planState('2026-12-01T10:00:00Z', '2026-12-01T11:00:00Z', false, now)).toBe('met_late');
    expect(planState('2026-12-01T11:00:00Z', null, false, now)).toBe('breached');
    expect(planState('2026-12-01T12:30:00Z', null, false, now)).toBe('at_risk');
    expect(planState('2026-12-01T18:00:00Z', null, false, now)).toBe('pending');
    expect(planState('2026-12-01T18:00:00Z', null, true, now)).toBe('paused');
  });
});

describe('change log field labels', () => {
  it('uses known labels and readable fallbacks', () => {
    expect(fieldLabel('configurationItemId')).toBe('Primary CI');
    expect(fieldLabel('accountManagerId')).toBe('Account manager');
    expect(fieldLabel('rmmSiteId')).toBe('Rmm site');
  });
});
