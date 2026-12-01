/**
 * Markdown typed in Taskora (notes, e-mails from the ticket page) rendered for
 * e-mail clients: a small, safe subset with inline styles (paragraphs, bold,
 * italic, strike, code, links, headings, bullet / numbered / check lists,
 * quotes, code blocks). All text is HTML-escaped first; only http(s) and
 * mailto links are kept.
 */

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const CODE_STYLE = 'font-family:Consolas,Menlo,monospace;font-size:13px;background:#f1f5f9;border-radius:3px;padding:1px 4px';
const LIST_RE = /^\s*([-*+]|\d+[.)])\s+/;
const BOX_RE = /^\[([ xX])\]\s+/;

function inline(raw: string, linkColor: string): string {
  const codes: string[] = [];
  let s = esc(raw).replace(/`([^`\n]+)`/g, (_, c: string) => {
    codes.push(c);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s.replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)/gi, `<a href="$2" style="color:${linkColor}">$1</a>`);
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  s = s.replace(/~~([^~\n]+)~~/g, '<s>$1</s>');
  s = s.replace(/(^|[\s(>])\*([^*\s][^*\n]*?)\*(?=$|[\s.,;:!?)<])/g, '$1<em>$2</em>');
  s = s.replace(/(^|[\s(>])_([^_\s][^_\n]*?)_(?=$|[\s.,;:!?)<])/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, n: string) => `<code style="${CODE_STYLE}">${codes[Number(n)]}</code>`);
}

export function markdownEmailHtml(text: string, linkColor = '#005AA3'): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p style="margin:0 0 10px">${para.map((l) => inline(l, linkColor)).join('<br>')}</p>`);
    para = [];
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (/^\s*```/.test(line)) {
      flush();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i]!)) buf.push(lines[i++]!);
      i++;
      out.push(`<pre style="margin:0 0 10px;padding:10px 12px;background:#f1f5f9;border-radius:4px;font-family:Consolas,Menlo,monospace;font-size:13px;white-space:pre-wrap">${esc(buf.join('\n'))}</pre>`);
      continue;
    }
    if (!line.trim()) {
      flush();
      i++;
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      out.push(`<p style="margin:12px 0 6px;font-weight:700;color:#0f172a">${inline(heading[1]!, linkColor)}</p>`);
      i++;
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      flush();
      out.push('<hr style="border:0;border-top:1px solid #e2e8f0;margin:12px 0">');
      i++;
      continue;
    }
    if (LIST_RE.test(line)) {
      flush();
      const ordered = /^\s*\d/.test(line);
      const items: string[] = [];
      let checklist = true;
      while (i < lines.length && LIST_RE.test(lines[i]!)) {
        let item = lines[i]!.replace(LIST_RE, '');
        const box = BOX_RE.exec(item);
        if (box) item = `${box[1] === ' ' ? '☐' : '☑'} ${item.slice(box[0].length)}`;
        else checklist = false;
        items.push(`<li style="margin:2px 0">${inline(item, linkColor)}</li>`);
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag} style="margin:0 0 10px;padding-left:${checklist && !ordered ? '4px;list-style:none' : '22px'}">${items.join('')}</${tag}>`);
      continue;
    }
    if (/^>\s?/.test(line)) {
      flush();
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i]!)) buf.push(lines[i++]!.replace(/^>\s?/, ''));
      out.push(`<div style="margin:0 0 10px;padding-left:10px;border-left:3px solid #cbd5e1;color:#64748b">${buf.map((l) => inline(l, linkColor)).join('<br>')}</div>`);
      continue;
    }
    para.push(line);
    i++;
  }
  flush();
  return out.join('');
}

/** Plain-text version: Markdown markers removed, links written as "text (url)". */
export function markdownToPlain(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => !/^\s*```/.test(l))
    .map((l) =>
      l
        .replace(/^#{1,6}\s+/, '')
        .replace(/^(\s*[-*+]\s+)\[ \]\s+/, '$1☐ ')
        .replace(/^(\s*[-*+]\s+)\[[xX]\]\s+/, '$1☑ ')
        .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, '$1 ($2)')
        .replace(/\*\*([^*\n]+)\*\*/g, '$1')
        .replace(/__([^_\n]+)__/g, '$1')
        .replace(/~~([^~\n]+)~~/g, '$1')
        .replace(/`([^`\n]+)`/g, '$1'),
    )
    .join('\n');
}
