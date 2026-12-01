import { X } from 'lucide-react';
import { EntityPicker, type EntityKind } from './entity-picker';

export interface PickedItem {
  id: number;
  label: string;
}

/**
 * Several related records as removable chips plus a search box to add more
 * (additional contacts, additional CIs…). `exclude` hides ids already used
 * elsewhere, such as the primary contact.
 */
export function MultiEntityPicker({
  kind,
  value,
  onChange,
  filter,
  disabled,
  placeholder = 'Add…',
  exclude = [],
}: {
  kind: EntityKind;
  value: PickedItem[];
  onChange: (items: PickedItem[]) => void;
  filter?: Record<string, string | number | undefined | null>;
  disabled?: boolean;
  placeholder?: string;
  exclude?: (number | null | undefined)[];
}) {
  return (
    <div className="space-y-1.5">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Selected">
          {value.map((item) => (
            <li key={item.id} className="inline-flex max-w-full items-center gap-1 rounded-[var(--radius)] border border-border bg-surface-2 py-0.5 pl-2 pr-0.5 text-[12px]">
              <span className="truncate">{item.label}</span>
              <button
                type="button"
                aria-label={`Remove ${item.label}`}
                disabled={disabled}
                onClick={() => onChange(value.filter((v) => v.id !== item.id))}
                className="flex size-6 items-center justify-center rounded text-subtle hover:bg-danger-soft hover:text-danger"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <EntityPicker
        kind={kind}
        value={null}
        filter={filter}
        disabled={disabled}
        clearable={false}
        placeholder={placeholder}
        onChange={(id, option) => {
          if (!id || value.some((v) => v.id === id) || exclude.includes(id)) return;
          onChange([...value, { id, label: option?.label ?? `#${id}` }]);
        }}
      />
    </div>
  );
}
