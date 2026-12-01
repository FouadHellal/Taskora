import { Fragment, useMemo } from 'react';
import { Marked, type Tokens } from 'marked';
import DOMPurify from 'dompurify';
import { NOTE_IMAGE_URL_RE, splitNoteImages } from '@taskora/shared';
import { cn } from '@/lib/utils';

const STAFF_IMAGES = [NOTE_IMAGE_URL_RE];

/** Attachment images are always requested for inline display. */
function inlineUrl(url: string) {
  return NOTE_IMAGE_URL_RE.test(url) && !url.endsWith('?inline=true') ? `${url}?inline=true` : url;
}

const escapeHtml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const SAFE_LINK = /^(https?:\/\/|mailto:|\/)/i;

/** One Markdown renderer per image allow-list (staff and portal). */
const renderers = new Map<RegExp[], Marked>();
function rendererFor(allow: RegExp[]) {
  let md = renderers.get(allow);
  if (md) return md;
  md = new Marked({ gfm: true, breaks: true });
  md.use({
    renderer: {
      // Typed HTML is shown as text ("replace <username> with …"), never interpreted.
      html: (token: Tokens.HTML | Tokens.Tag) => escapeHtml(token.text),
      image: ({ href, text }: Tokens.Image) => {
        if (!allow.some((re) => re.test(href))) return escapeHtml(`![${text}](${href})`);
        const url = escapeHtml(inlineUrl(href));
        const alt = escapeHtml(text);
        return `<a href="${url}" class="note-img" title="${alt || 'Image'} (open full size)"><img src="${url}" alt="${alt}" loading="lazy"></a>`;
      },
      link({ href, title, tokens }: Tokens.Link) {
        const inner = this.parser.parseInline(tokens);
        if (!SAFE_LINK.test(href)) return inner;
        return `<a href="${escapeHtml(href)}"${title ? ` title="${escapeHtml(title)}"` : ''}>${inner}</a>`;
      },
    },
  });
  renderers.set(allow, md);
  return md;
}

const purify = DOMPurify();
purify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
  if (node.tagName === 'INPUT') node.setAttribute('disabled', '');
});

/** Markdown → sanitised HTML for ticket texts. Exported for tests. */
export function noteHtml(text: string, allow: RegExp[] = STAFF_IMAGES) {
  const raw = rendererFor(allow).parse(text, { async: false }) as string;
  return purify.sanitize(raw, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'b', 'em', 'i', 'del', 's', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'input'],
    ALLOWED_ATTR: ['href', 'title', 'src', 'alt', 'loading', 'class', 'type', 'checked', 'disabled', 'align', 'start'],
  });
}

/**
 * Safe rendering of ticket texts (notes, description, resolution, time
 * entries): Markdown (bold, lists, code, links, tables, checklists) with
 * pasted images (`![name](/api/v1/attachments/file/<id>?inline=true)`) shown
 * inline. Raw HTML is never interpreted and only whitelisted image URLs render.
 * `plain` keeps the text as typed (used for e-mails received from clients).
 */
export function NoteBody({
  text,
  className,
  allow = STAFF_IMAGES,
  thumbs,
  plain,
}: {
  text: string | null | undefined;
  className?: string;
  allow?: RegExp[];
  thumbs?: boolean;
  plain?: boolean;
}) {
  const html = useMemo(() => (plain ? null : noteHtml(text ?? '', allow)), [text, allow, plain]);
  const segments = useMemo(() => (plain ? splitNoteImages(text ?? '', allow) : []), [text, allow, plain]);
  if (html !== null) return <div className={cn('markdown note-md', thumbs && 'note-thumbs', className)} dangerouslySetInnerHTML={{ __html: html }} />;
  return (
    <div className={cn('prose-note', className)}>
      {segments.map((seg, i) =>
        seg.type === 'text' ? (
          <Fragment key={i}>{seg.text}</Fragment>
        ) : (
          <a key={i} href={inlineUrl(seg.url)} target="_blank" rel="noopener noreferrer" className="my-1 inline-block max-w-full align-top" title={`${seg.alt || 'Image'} (open full size)`}>
            <img
              src={inlineUrl(seg.url)}
              alt={seg.alt}
              loading="lazy"
              className={cn('max-w-full rounded-md border border-border bg-surface-2 object-contain', thumbs ? 'max-h-24' : 'max-h-[28rem]')}
            />
          </a>
        ),
      )}
    </div>
  );
}
