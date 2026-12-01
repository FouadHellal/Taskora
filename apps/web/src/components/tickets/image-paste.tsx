import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type TextareaHTMLAttributes } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Bold, Code, Eye, Heading, ImagePlus, Italic, Link2, List, ListChecks, ListOrdered, Pencil, Quote } from 'lucide-react';
import { toast } from 'sonner';
import { noteImageMarkdown } from '@taskora/shared';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Textarea } from '../ui/input';
import { Tooltip } from '../ui/overlays';
import { NoteBody } from './note-body';
import { applyFormat, type MdFormat } from './markdown-format';

const IMAGE_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };

const pad = (n: number) => String(n).padStart(2, '0');

/** `screenshot-YYYYMMDD-HHmmss.png` (local time), with a suffix for several images. */
export function screenshotName(type: string, at = new Date(), index = 0) {
  const stamp = `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`;
  return `screenshot-${stamp}${index ? `-${index + 1}` : ''}.${IMAGE_TYPES[type] ?? 'png'}`;
}

function filesOf(list: DataTransferItemList | null | undefined, files: FileList | null | undefined): File[] {
  const out = [...(files ?? [])];
  if (!out.length && list) for (const item of list) if (item.kind === 'file') out.push(...[item.getAsFile()].filter((f): f is File => !!f));
  return out;
}

/**
 * Paste / drag-and-drop of images into a ticket text: each image is uploaded
 * as a ticket attachment and a markdown image tag is inserted at the cursor
 * (an "Uploading…" placeholder is shown meanwhile).
 */
export function useImagePaste({
  ticketId,
  value,
  onValueChange,
  textarea,
}: {
  ticketId?: number | null;
  value: string;
  onValueChange: (v: string) => void;
  textarea: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const qc = useQueryClient();
  const latest = useRef(value);
  latest.current = value;
  const [uploading, setUploading] = useState(0);
  const set = (v: string) => {
    latest.current = v;
    onValueChange(v);
  };

  const insert = async (files: File[], pasted: boolean) => {
    if (!ticketId || !files.length) return;
    const now = new Date();
    const named = files.map((f, i) => (pasted || !f.name || /^image\.\w+$/i.test(f.name) ? new File([f], screenshotName(f.type, now, i), { type: f.type }) : f));
    const tokens = named.map((f, i) => `![Uploading ${f.name}…${i ? ` ${i + 1}` : ''}]()`);
    const el = textarea.current;
    const cur = latest.current;
    const start = el ? el.selectionStart : cur.length;
    const end = el ? el.selectionEnd : cur.length;
    const before = cur.slice(0, start);
    const after = cur.slice(end);
    const block = `${before && !before.endsWith('\n') ? '\n' : ''}${tokens.join('\n')}${after.startsWith('\n') ? '' : '\n'}`;
    set(before + block + after);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.selectionStart = el.selectionEnd = (before + block).length;
    });

    setUploading((n) => n + named.length);
    await Promise.all(
      named.map(async (file, i) => {
        try {
          const res = await api.upload<{ data: { id: number; fileName: string }[] }>(`/attachments/ticket/${ticketId}`, [file]);
          const row = res.data[0]!;
          set(latest.current.replace(tokens[i]!, noteImageMarkdown(row.fileName, row.id)));
        } catch (e) {
          set(latest.current.replace(`${tokens[i]}\n`, '').replace(tokens[i]!, ''));
          toast.error(`Could not upload ${file.name}${e instanceof ApiError ? `: ${e.message}` : ''}`);
        } finally {
          setUploading((n) => n - 1);
        }
      }),
    );
    qc.invalidateQueries({ queryKey: ['attachments', 'ticket', ticketId] });
    qc.invalidateQueries({ queryKey: ['timeline', ticketId] });
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!ticketId) return;
    const files = filesOf(e.clipboardData?.items, e.clipboardData?.files);
    const images = files.filter((f) => IMAGE_TYPES[f.type]);
    // Office apps put both text and a picture of it on the clipboard: keep the text.
    if (!images.length || e.clipboardData.types.includes('text/plain')) return;
    e.preventDefault();
    void insert(images, true);
  };

  const onDragOver = (e: DragEvent<HTMLTextAreaElement>) => {
    if (ticketId && e.dataTransfer.types.includes('Files')) e.preventDefault();
  };

  const onDrop = (e: DragEvent<HTMLTextAreaElement>) => {
    if (!ticketId) return;
    const files = filesOf(null, e.dataTransfer.files);
    if (!files.length) return;
    e.preventDefault();
    const images = files.filter((f) => IMAGE_TYPES[f.type]);
    if (images.length < files.length) toast.info('Only PNG, JPEG, GIF and WebP images can be dropped into the text; add other files on the Attachments tab.');
    if (images.length) void insert(images, false);
  };

  const insertFiles = (files: File[]) => {
    const images = files.filter((f) => IMAGE_TYPES[f.type]);
    if (images.length < files.length) toast.info('Only PNG, JPEG, GIF and WebP images can be put in the text; add other files on the Attachments tab.');
    return insert(images, false);
  };

  return { onPaste, onDragOver, onDrop, uploading, insertFiles };
}

type ImageTextareaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  /** Ticket the pasted images are attached to; without one, pasting behaves normally. */
  ticketId?: number | null;
  value: string;
  onValueChange: (v: string) => void;
  /** Reports whether images are still uploading (e.g. to disable a submit button). */
  onBusyChange?: (busy: boolean) => void;
  hint?: boolean;
  /** Markdown toolbar with Write / Preview and a character counter (on by default). */
  toolbar?: boolean;
  wrapperClassName?: string;
};

const TOOLS: { format: MdFormat; label: string; icon: typeof Bold; keys?: string }[] = [
  { format: 'bold', label: 'Bold', icon: Bold, keys: 'Ctrl+B' },
  { format: 'italic', label: 'Italic', icon: Italic, keys: 'Ctrl+I' },
  { format: 'heading', label: 'Heading', icon: Heading },
  { format: 'bullets', label: 'Bulleted list', icon: List },
  { format: 'numbers', label: 'Numbered list', icon: ListOrdered },
  { format: 'checklist', label: 'Checklist', icon: ListChecks },
  { format: 'quote', label: 'Quote', icon: Quote },
  { format: 'code', label: 'Code', icon: Code },
  { format: 'link', label: 'Link', icon: Link2, keys: 'Ctrl+K' },
];

const SHORTCUTS: Record<string, MdFormat> = { b: 'bold', i: 'italic', k: 'link' };

const toolClass = 'flex size-10 items-center sm:size-7 justify-center rounded text-muted hover:bg-surface hover:text-foreground disabled:pointer-events-none disabled:opacity-40';

/**
 * Markdown text field for ticket texts: formatting toolbar, Write / Preview,
 * character counter, and images that can be pasted, dropped or picked (they
 * are uploaded to the ticket and shown inline, see `useImagePaste`).
 */
export const ImageTextarea = forwardRef<HTMLTextAreaElement, ImageTextareaProps>(function ImageTextarea(
  { ticketId, value, onValueChange, onBusyChange, hint = true, toolbar = true, wrapperClassName, className, onPaste, onDrop, onDragOver, onKeyDown, ...rest },
  ref,
) {
  const inner = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(false);
  useImperativeHandle(ref, () => inner.current!, []);
  const paste = useImagePaste({ ticketId, value, onValueChange, textarea: inner });
  const busy = paste.uploading > 0;
  const busyCallback = useRef(onBusyChange);
  busyCallback.current = onBusyChange;
  const reported = useRef(false);
  useEffect(() => {
    if (busy === reported.current) return;
    reported.current = busy;
    busyCallback.current?.(busy);
  }, [busy]);

  const format = (f: MdFormat) => {
    const el = inner.current;
    if (!el) return;
    const next = applyFormat(el.value, el.selectionStart, el.selectionEnd, f);
    el.focus();
    // Replace through the browser so Ctrl+Z keeps working; fall back to setting the value.
    el.setSelectionRange(next.replaceFrom, next.replaceTo);
    let ok = false;
    try {
      ok = document.execCommand('insertText', false, next.insert);
    } catch {
      ok = false;
    }
    const restore = () => {
      el.focus();
      el.setSelectionRange(next.selStart, next.selEnd);
    };
    if (ok && el.value === next.value) restore();
    else {
      onValueChange(next.value);
      // Wait for React to write the new value before selecting inside it.
      setTimeout(restore, 0);
    }
  };

  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || !toolbar || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    const f = SHORTCUTS[e.key.toLowerCase()];
    if (!f) return;
    e.preventDefault();
    format(f);
  };

  const counter = rest.maxLength ? `${value.length.toLocaleString()} / ${Number(rest.maxLength).toLocaleString()}` : `${value.length.toLocaleString()} characters`;

  return (
    <div className={cn('min-w-0', wrapperClassName)}>
      {toolbar && (
        <div className="flex flex-wrap items-center gap-0.5 rounded-t-[var(--radius)] border border-b-0 border-border bg-surface-2 px-1 py-0.5" role="toolbar" aria-label="Formatting">
          {TOOLS.map((tool) => (
            <Tooltip key={tool.format} content={tool.keys ? `${tool.label} (${tool.keys})` : tool.label}>
              <button
                type="button"
                className={toolClass}
                aria-label={tool.label}
                disabled={preview || rest.disabled}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => format(tool.format)}
              >
                <tool.icon className="size-3.5" />
              </button>
            </Tooltip>
          ))}
          {ticketId ? (
            <Tooltip content="Insert image (you can also paste or drop it in the text)">
              <button type="button" className={toolClass} aria-label="Insert image" disabled={preview || rest.disabled} onClick={() => picker.current?.click()}>
                <ImagePlus className="size-3.5" />
              </button>
            </Tooltip>
          ) : null}
          <input
            ref={picker}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              if (files.length) void paste.insertFiles(files);
            }}
          />
          <div className="ml-auto flex items-center rounded border border-border bg-surface p-0.5 text-[11px]" role="group" aria-label="Editor mode">
            <button
              type="button"
              aria-pressed={!preview}
              className={cn('flex h-6 items-center gap-1 rounded px-2', !preview ? 'bg-primary-soft font-medium text-primary' : 'text-muted hover:text-foreground')}
              onClick={() => {
                setPreview(false);
                requestAnimationFrame(() => inner.current?.focus());
              }}
            >
              <Pencil className="size-3" /> Write
            </button>
            <button
              type="button"
              aria-pressed={preview}
              className={cn('flex h-6 items-center gap-1 rounded px-2', preview ? 'bg-primary-soft font-medium text-primary' : 'text-muted hover:text-foreground')}
              onClick={() => setPreview(true)}
            >
              <Eye className="size-3" /> Preview
            </button>
          </div>
        </div>
      )}
      {toolbar && preview && (
        <div
          className="overflow-auto rounded-b-[var(--radius)] border border-border bg-surface px-3 py-2 text-[13px]"
          style={{ minHeight: `${Number(rest.rows ?? 3) * 1.5 + 1}rem` }}
        >
          {value.trim() ? <NoteBody text={value} /> : <p className="text-muted">Nothing to preview yet.</p>}
        </div>
      )}
      <Textarea
        ref={inner}
        value={value}
        hidden={toolbar && preview}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={keyDown}
        onPaste={(e) => {
          onPaste?.(e);
          if (!e.defaultPrevented) paste.onPaste(e);
        }}
        onDragOver={(e) => {
          onDragOver?.(e);
          paste.onDragOver(e);
        }}
        onDrop={(e) => {
          onDrop?.(e);
          if (!e.defaultPrevented) paste.onDrop(e);
        }}
        className={cn(toolbar && 'rounded-t-none', className)}
        {...rest}
      />
      {(hint && ticketId) || toolbar ? (
        <div className={cn('mt-1 flex items-center gap-1 text-[11px]', busy ? 'text-primary' : 'text-subtle')}>
          {hint && ticketId ? (
            <>
              <ImagePlus className={cn('size-3', busy && 'animate-pulse')} />
              {busy ? `Uploading image${paste.uploading > 1 ? 's' : ''}…` : toolbar ? 'Paste or drop images · Markdown' : 'Paste or drop images'}
            </>
          ) : (
            'Markdown'
          )}
          {toolbar && <span className="ml-auto tabular-nums">{counter}</span>}
        </div>
      ) : null}
    </div>
  );
});
