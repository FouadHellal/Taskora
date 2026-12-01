import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckSquare } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, fmtStamp } from '@/lib/utils';
import { Card, CardHeader, Skeleton } from '../ui/misc';

interface MyTodo {
  id: number;
  title: string;
  dueAt: string | null;
  entityType: 'company' | 'contact' | 'ci';
  entityId: number;
  recordName: string | null;
}

const PATH = { company: '/companies', contact: '/contacts', ci: '/assets' } as const;

/** Open to-dos assigned to me (from companies, contacts and CIs), overdue first. */
export function MyTodosCard() {
  const q = useQuery({ queryKey: ['todos-mine'], queryFn: () => api.get<{ data: MyTodo[] }>('/todos/mine') });
  const rows = q.data?.data ?? [];
  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <CheckSquare className="size-4 text-muted" /> My to-dos
          </span>
        }
      />
      <ul className="divide-y divide-border">
        {q.isLoading && (
          <li className="p-4">
            <Skeleton className="h-10" />
          </li>
        )}
        {!q.isLoading && rows.length === 0 && <li className="px-4 py-6 text-center text-xs text-muted">No open to-dos. Add them on a company, contact or CI.</li>}
        {rows.map((t) => {
          const overdue = t.dueAt && new Date(t.dueAt).getTime() < Date.now();
          return (
            <li key={t.id}>
              <Link to={`${PATH[t.entityType]}/${t.entityId}`} className="block px-4 py-2 hover:bg-surface-2">
                <p className="truncate text-[13px] font-medium">{t.title}</p>
                <p className="truncate text-xs text-muted">
                  {t.recordName ?? '—'}
                  {t.dueAt && <span className={cn(overdue && 'font-medium text-danger')}> · due {fmtStamp(t.dueAt)}</span>}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
