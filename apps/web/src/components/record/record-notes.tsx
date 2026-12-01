import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { useLookups } from '@/lib/lookups';
import { cn, fmtStamp } from '@/lib/utils';
import { Button } from '../ui/button';
import { Input, Select } from '../ui/input';
import { Avatar } from '../ui/misc';
import { ConfirmDialog, Tooltip } from '../ui/overlays';
import { ImageTextarea } from '../tickets/image-paste';
import { NoteBody } from '../tickets/note-body';

export type RecordEntity = 'company' | 'contact' | 'ci';

interface RecordNote {
  id: number;
  body: string;
  visibility: string;
  userId: number | null;
  userName: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ToDo {
  id: number;
  title: string;
  dueAt: string | null;
  doneAt: string | null;
  assignedUserId: number | null;
  assigneeName: string | null;
}

const fail = (e: unknown, what: string) => toast.error(e instanceof ApiError ? e.message : `Could not ${what}`);

/** Notes on a company, contact or CI: Markdown, newest first, editable by their author. */
export function RecordNotes({ entity, id, canWrite }: { entity: RecordEntity; id: number; canWrite: boolean }) {
  const qc = useQueryClient();
  const me = useMe();
  const key = ['record-notes', entity, id];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<{ data: RecordNote[] }>(`/records/${entity}/${id}/notes`) });
  const [body, setBody] = useState('');
  const [editing, setEditing] = useState<{ id: number; body: string } | null>(null);
  const [deleting, setDeleting] = useState<RecordNote | null>(null);
  const add = useMutation({
    mutationFn: () => api.post(`/records/${entity}/${id}/notes`, { body }),
    onSuccess: () => {
      setBody('');
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => fail(e, 'add the note'),
  });
  const save = useMutation({
    mutationFn: (n: { id: number; body: string }) => api.patch(`/records/${entity}/${id}/notes/${n.id}`, { body: n.body }),
    onSuccess: () => {
      setEditing(null);
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => fail(e, 'save the note'),
  });
  const remove = useMutation({
    mutationFn: (noteId: number) => api.delete(`/records/${entity}/${id}/notes/${noteId}`),
    onSuccess: () => {
      setDeleting(null);
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => fail(e, 'delete the note'),
  });
  const notes = q.data?.data ?? [];
  return (
    <div className="space-y-3">
      {canWrite && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim()) add.mutate();
          }}
        >
          <ImageTextarea rows={3} value={body} onValueChange={setBody} placeholder="Add a note: decisions, agreements, things the next technician should know…" maxLength={50000} />
          <div className="flex justify-end">
            <Button type="submit" size="sm" variant="primary" disabled={!body.trim()} loading={add.isPending}>
              Add note
            </Button>
          </div>
        </form>
      )}
      {q.isLoading ? (
        <p className="py-4 text-center text-xs text-muted">Loading notes…</p>
      ) : notes.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted">No notes yet.</p>
      ) : (
        <ol className="space-y-2">
          {notes.map((n) => (
            <li key={n.id} className="group flex gap-2">
              <Avatar name={n.userName ?? 'System'} />
              <div className="min-w-0 flex-1 rounded-[var(--radius)] border border-border bg-surface">
                <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-2/60 px-3 py-1.5 text-[12px]">
                  <span className="font-medium">{n.userName ?? 'System'}</span>
                  <span className="text-[11px] text-subtle">{fmtStamp(n.createdAt)}</span>
                  {new Date(n.updatedAt).getTime() - new Date(n.createdAt).getTime() > 60_000 && <span className="text-[11px] text-subtle">(edited)</span>}
                  {canWrite && n.userId === me.user.id && editing?.id !== n.id && (
                    <span className="ml-auto flex gap-0.5 opacity-60 group-hover:opacity-100 focus-within:opacity-100">
                      <Tooltip content="Edit note">
                        <Button size="icon-sm" variant="ghost" aria-label="Edit note" onClick={() => setEditing({ id: n.id, body: n.body })}>
                          <Pencil />
                        </Button>
                      </Tooltip>
                      <Tooltip content="Delete note">
                        <Button size="icon-sm" variant="ghost" aria-label="Delete note" onClick={() => setDeleting(n)}>
                          <Trash2 />
                        </Button>
                      </Tooltip>
                    </span>
                  )}
                </div>
                <div className="px-3 py-2">
                  {editing?.id === n.id ? (
                    <div className="space-y-2">
                      <ImageTextarea rows={4} value={editing.body} onValueChange={(v) => setEditing({ id: n.id, body: v })} autoFocus />
                      <div className="flex gap-2">
                        <Button size="sm" variant="primary" disabled={!editing.body.trim()} loading={save.isPending} onClick={() => save.mutate(editing)}>
                          Save note
                        </Button>
                        <Button size="sm" onClick={() => setEditing(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <NoteBody text={n.body} className="text-[13px]" />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting ? `Delete the note from ${fmtStamp(deleting.createdAt)}?` : 'Delete note?'}
        description="The note is removed for everyone. This cannot be undone."
        confirmLabel="Delete note"
        danger
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </div>
  );
}

/** Follow-ups on a company, contact or CI: open first (by due date), then done. */
export function RecordTodos({ entity, id, canWrite }: { entity: RecordEntity; id: number; canWrite: boolean }) {
  const qc = useQueryClient();
  const L = useLookups().data;
  const key = ['record-todos', entity, id];
  const q = useQuery({ queryKey: key, queryFn: () => api.get<{ data: ToDo[] }>(`/records/${entity}/${id}/todos`) });
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [assignee, setAssignee] = useState('');
  const [deletingTodo, setDeletingTodo] = useState<ToDo | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ['todos-mine'] });
  };
  const add = useMutation({
    mutationFn: () => api.post(`/records/${entity}/${id}/todos`, { title, dueAt: due ? new Date(due).toISOString() : null, assignedUserId: assignee ? Number(assignee) : null }),
    onSuccess: () => {
      setTitle('');
      setDue('');
      refresh();
    },
    onError: (e) => fail(e, 'add the to-do'),
  });
  const toggle = useMutation({
    mutationFn: (t: ToDo) => api.patch(`/records/${entity}/${id}/todos/${t.id}`, { done: !t.doneAt }),
    onSuccess: refresh,
    onError: (e) => fail(e, 'update the to-do'),
  });
  const remove = useMutation({
    mutationFn: (todoId: number) => api.delete(`/records/${entity}/${id}/todos/${todoId}`),
    onSuccess: () => {
      setDeletingTodo(null);
      refresh();
    },
    onError: (e) => fail(e, 'delete the to-do'),
  });
  const todos = q.data?.data ?? [];
  const techs = (L?.users ?? []).filter((u) => u.isActive);
  return (
    <div className="space-y-3">
      {canWrite && (
        <form
          className="grid gap-2 sm:grid-cols-[1fr_190px_170px_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) add.mutate();
          }}
        >
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What needs to happen?" aria-label="To-do" maxLength={500} />
          <Input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due" />
          <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="Assigned to" placeholder="Assign to me" options={techs.map((u) => ({ value: u.id, label: `${u.firstName} ${u.lastName}` }))} />
          <Button type="submit" variant="primary" disabled={!title.trim()} loading={add.isPending}>
            <Plus /> Add to-do
          </Button>
        </form>
      )}
      {q.isLoading ? (
        <p className="py-4 text-center text-xs text-muted">Loading to-dos…</p>
      ) : todos.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted">No to-dos.</p>
      ) : (
        <ul className="divide-y divide-border rounded-[var(--radius)] border border-border">
          {todos.map((t) => {
            const overdue = !t.doneAt && t.dueAt && new Date(t.dueAt).getTime() < Date.now();
            return (
              <li key={t.id} className="group flex items-center gap-2 px-3 py-2 text-[13px]">
                <button
                  type="button"
                  disabled={!canWrite}
                  aria-label={t.doneAt ? `Mark "${t.title}" as open` : `Mark "${t.title}" as done`}
                  aria-pressed={!!t.doneAt}
                  onClick={() => toggle.mutate(t)}
                  className={cn('flex size-8 shrink-0 items-center justify-center rounded', t.doneAt ? 'text-success' : 'text-subtle hover:text-primary')}
                >
                  {t.doneAt ? <CheckCircle2 className="size-4" /> : <Circle className="size-4" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className={cn(t.doneAt && 'text-muted line-through')}>{t.title}</div>
                  <div className="text-[11px] text-muted">
                    {t.assigneeName ?? 'Unassigned'}
                    {t.dueAt && <span className={cn(overdue && 'font-medium text-danger')}> · due {fmtStamp(t.dueAt)}</span>}
                  </div>
                </div>
                {canWrite && (
                  <Tooltip content="Delete to-do">
                    <Button size="icon-sm" variant="ghost" aria-label={`Delete "${t.title}"`} className="opacity-60 group-hover:opacity-100" onClick={() => setDeletingTodo(t)}>
                      <Trash2 />
                    </Button>
                  </Tooltip>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={!!deletingTodo}
        onOpenChange={(o) => !o && setDeletingTodo(null)}
        title={deletingTodo ? `Delete the to-do "${deletingTodo.title}"?` : 'Delete to-do?'}
        description="Mark it as done instead if you want to keep a record of it."
        confirmLabel="Delete to-do"
        danger
        loading={remove.isPending}
        onConfirm={() => deletingTodo && remove.mutate(deletingTodo.id)}
      />
    </div>
  );
}
