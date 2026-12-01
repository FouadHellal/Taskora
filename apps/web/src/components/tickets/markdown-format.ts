/** Markdown formatting actions of the ticket text toolbar (pure functions, unit tested). */

export type MdFormat = 'bold' | 'italic' | 'code' | 'link' | 'heading' | 'bullets' | 'numbers' | 'checklist' | 'quote';

export type FormatResult = {
  /** Full new text. */
  value: string;
  /** Range of the old text that is replaced, and the text that replaces it. */
  replaceFrom: number;
  replaceTo: number;
  insert: string;
  /** Selection to restore afterwards. */
  selStart: number;
  selEnd: number;
};

const INLINE: Partial<Record<MdFormat, { mark: string; placeholder: string }>> = {
  bold: { mark: '**', placeholder: 'bold text' },
  italic: { mark: '_', placeholder: 'italic text' },
  code: { mark: '`', placeholder: 'code' },
};

const LINE_PREFIX: Partial<Record<MdFormat, { re: RegExp; prefix: (i: number) => string }>> = {
  heading: { re: /^#{1,6} /, prefix: () => '### ' },
  bullets: { re: /^[-*] (?!\[[ xX]\] )/, prefix: () => '- ' },
  numbers: { re: /^\d+\. /, prefix: (i) => `${i + 1}. ` },
  checklist: { re: /^[-*] \[[ xX]\] /, prefix: () => '- [ ] ' },
  quote: { re: /^> ?/, prefix: () => '> ' },
};

function result(value: string, from: number, to: number, insert: string, selStart: number, selEnd: number): FormatResult {
  return { value: value.slice(0, from) + insert + value.slice(to), replaceFrom: from, replaceTo: to, insert, selStart, selEnd };
}

export function applyFormat(value: string, start: number, end: number, format: MdFormat): FormatResult {
  const s = Math.max(0, Math.min(start, end));
  const e = Math.min(value.length, Math.max(start, end));
  const selected = value.slice(s, e);

  if (format === 'link') {
    const text = selected || 'link text';
    const insert = `[${text}](https://)`;
    // With a selection, put the cursor on the URL; otherwise select the placeholder text.
    return selected ? result(value, s, e, insert, s + text.length + 3, s + text.length + 11) : result(value, s, e, insert, s + 1, s + 1 + text.length);
  }

  if (format === 'code' && selected.includes('\n')) {
    const lead = s > 0 && value[s - 1] !== '\n' ? '\n' : '';
    const insert = `${lead}\`\`\`\n${selected.replace(/\n$/, '')}\n\`\`\`\n`;
    return result(value, s, e, insert, s + lead.length + 4, s + lead.length + 4 + selected.replace(/\n$/, '').length);
  }

  const inline = INLINE[format];
  if (inline) {
    const { mark, placeholder } = inline;
    const m = mark.length;
    // Toggle off when the selection is already wrapped (inside or including the marks).
    if (selected.length >= 2 * m && selected.startsWith(mark) && selected.endsWith(mark)) {
      const inner = selected.slice(m, -m);
      return result(value, s, e, inner, s, s + inner.length);
    }
    if (s >= m && value.slice(s - m, s) === mark && value.slice(e, e + m) === mark) {
      return result(value, s - m, e + m, selected, s - m, s - m + selected.length);
    }
    const text = selected || placeholder;
    return result(value, s, e, `${mark}${text}${mark}`, s + m, s + m + text.length);
  }

  const line = LINE_PREFIX[format]!;
  const lineStart = value.lastIndexOf('\n', s - 1) + 1;
  let lineEnd = value.indexOf('\n', e > s && value[e - 1] === '\n' ? e - 1 : e);
  if (lineEnd === -1) lineEnd = value.length;
  const lines = value.slice(lineStart, lineEnd).split('\n');
  const content = lines.filter((l) => l.trim());
  const allSet = content.length > 0 && content.every((l) => line.re.test(l));
  let n = 0;
  const next = lines.map((l) => {
    if (allSet) return l.replace(line.re, '');
    if (!l.trim() && lines.length > 1) return l;
    // Switching list type: drop another list / heading / quote prefix first.
    const bare = l.replace(/^(#{1,6} |[-*] \[[ xX]\] |[-*] |\d+\. |> ?)/, '');
    return line.prefix(n++) + bare;
  });
  const insert = next.join('\n');
  if (lines.length === 1 && !allSet && !selected) {
    // Single empty or partly typed line: keep the cursor at the end of the line.
    return result(value, lineStart, lineEnd, insert, lineStart + insert.length, lineStart + insert.length);
  }
  return result(value, lineStart, lineEnd, insert, lineStart, lineStart + insert.length);
}
