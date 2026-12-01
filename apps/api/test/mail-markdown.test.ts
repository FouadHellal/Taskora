import { describe, expect, it } from 'vitest';
import { markdownEmailHtml, markdownToPlain } from '../src/lib/mail-markdown.js';

describe('Markdown in e-mails', () => {
  it('renders bold, italic, code, links and lists with inline styles', () => {
    const html = markdownEmailHtml('Hello **Jean**, run `ipconfig` and see [the guide](https://kb.example/1).\n\n- one\n- two\n\n1. first\n2. second');
    expect(html).toContain('<strong>Jean</strong>');
    expect(html).toMatch(/<code style="[^"]+">ipconfig<\/code>/);
    expect(html).toContain('<a href="https://kb.example/1" style="color:#005AA3">the guide</a>');
    expect(html).toMatch(/<ul[^>]*><li[^>]*>one<\/li><li[^>]*>two<\/li><\/ul>/);
    expect(html).toMatch(/<ol[^>]*><li[^>]*>first<\/li>/);
  });

  it('escapes HTML and drops unsafe links', () => {
    const html = markdownEmailHtml('<script>alert(1)</script> [x](javascript:alert(1)) <b onclick="x">hi</b>');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b onclick');
    expect(html).not.toContain('href="javascript');
    expect(html).toContain('&lt;script&gt;');
  });

  it('keeps underscores inside words and file names', () => {
    expect(markdownEmailHtml('see screenshot_2026_11_27.png and my_var')).not.toContain('<em>');
    expect(markdownEmailHtml('this is _important_ now')).toContain('<em>important</em>');
  });

  it('shows checklists, quotes, headings and code blocks', () => {
    const html = markdownEmailHtml('### Steps\n- [x] Rebooted\n- [ ] Replace cable\n\n> client said it fails at 9am\n\n```\nGet-Service spooler\n```');
    expect(html).toContain('font-weight:700;color:#0f172a">Steps</p>');
    expect(html).toContain('☑ Rebooted');
    expect(html).toContain('☐ Replace cable');
    expect(html).toContain('border-left:3px solid #cbd5e1');
    expect(html).toMatch(/<pre[^>]*>Get-Service spooler<\/pre>/);
  });

  it('makes a readable plain-text version', () => {
    expect(markdownToPlain('**Done**: see [guide](https://kb.example/1)\n- [ ] check `dns`\n```\ncode\n```')).toBe('Done: see guide (https://kb.example/1)\n- ☐ check dns\ncode');
  });
});
