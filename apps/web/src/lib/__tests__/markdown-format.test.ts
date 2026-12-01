import { describe, expect, it } from 'vitest';
import { applyFormat } from '../../components/tickets/markdown-format';

const fmt = (text: string, s: number, e: number, f: Parameters<typeof applyFormat>[3]) => applyFormat(text, s, e, f);

describe('markdown toolbar formatting', () => {
  it('wraps the selection in bold and selects the text inside', () => {
    const r = fmt('Restart the server now', 12, 18, 'bold');
    expect(r.value).toBe('Restart the **server** now');
    expect(r.value.slice(r.selStart, r.selEnd)).toBe('server');
  });

  it('inserts a placeholder without selection and toggles bold off again', () => {
    const r = fmt('', 0, 0, 'bold');
    expect(r.value).toBe('**bold text**');
    expect(r.value.slice(r.selStart, r.selEnd)).toBe('bold text');
    const off = fmt(r.value, r.selStart, r.selEnd, 'bold');
    expect(off.value).toBe('bold text');
  });

  it('turns lines into a bulleted, numbered or check list and back', () => {
    const text = 'Check cables\nReboot switch\n';
    const bullets = fmt(text, 0, text.length - 1, 'bullets');
    expect(bullets.value).toBe('- Check cables\n- Reboot switch\n');
    const numbers = fmt(bullets.value, 0, bullets.value.length - 1, 'numbers');
    expect(numbers.value).toBe('1. Check cables\n2. Reboot switch\n');
    const checks = fmt(numbers.value, 0, 3, 'checklist');
    expect(checks.value).toBe('- [ ] Check cables\n2. Reboot switch\n');
    const plain = fmt('- a\n- b', 0, 7, 'bullets');
    expect(plain.value).toBe('a\nb');
  });

  it('makes a fenced code block of a multi-line selection', () => {
    const r = fmt('Run:\nipconfig /all\nping 8.8.8.8', 5, 31, 'code');
    expect(r.value).toBe('Run:\n```\nipconfig /all\nping 8.8.8.8\n```\n');
  });

  it('builds a link and puts the cursor on the URL', () => {
    const r = fmt('See IT Glue', 4, 11, 'link');
    expect(r.value).toBe('See [IT Glue](https://)');
    expect(r.value.slice(r.selStart, r.selEnd)).toBe('https://');
  });

  it('prefixes the current line for a heading or quote with no selection', () => {
    expect(fmt('Summary', 3, 3, 'heading').value).toBe('### Summary');
    expect(fmt('a\nquoted', 4, 4, 'quote').value).toBe('a\n> quoted');
  });
});
