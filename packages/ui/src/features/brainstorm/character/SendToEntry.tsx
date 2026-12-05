import { useState } from 'react';
import { SUMMARY_TARGET, appendText, type Entry } from '@wb/core/shared';
import { codexApi, useCodexMutation, useTemplates } from '@/lib/queries';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Select } from '@/components/ui/Field';
import { toast, toastError } from '@/components/ui/Toast';

export interface SendItem {
  label: string;
  text: string;
  /** The field this most likely belongs in; the writer can change it per item. */
  suggest?: string;
}

/**
 * Copy workshop answers into the entry's own fields, each to the field chosen for it, added
 * after whatever is there. Nothing in the entry is replaced, and text already in a field
 * isn't added twice.
 */
export function SendToEntry({
  entry,
  items,
  open,
  onOpenChange,
}: {
  entry: Entry;
  items: SendItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const templates = useTemplates().data ?? [];
  const update = useCodexMutation(codexApi.updateEntry);
  const fields = [
    { key: SUMMARY_TARGET, label: 'Summary' },
    ...(templates
      .find((t) => t.type === entry.type)
      ?.fields.filter((f) => f.kind === 'longtext' || f.kind === 'text') ?? []),
  ];
  const valid = (key?: string) => (key && fields.some((f) => f.key === key) ? key : SUMMARY_TARGET);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [targets, setTargets] = useState<string[]>([]);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPicked(new Set(items.map((_, i) => i)));
      setTargets(items.map((it) => valid(it.suggest)));
    }
  }

  const current = (key: string) =>
    key === SUMMARY_TARGET ? entry.summary : (entry.fields[key] as unknown);

  const send = () => {
    const out: Record<string, string> = {};
    items.forEach((it, i) => {
      if (!picked.has(i) || !it.text.trim()) return;
      const key = targets[i] ?? SUMMARY_TARGET;
      const line = it.label ? `${it.label}: ${it.text.trim()}` : it.text.trim();
      out[key] = appendText(out[key] ?? current(key), line);
    });
    const { [SUMMARY_TARGET]: summary, ...fieldsPatch } = out;
    const changed = Object.keys(out).filter((k) => {
      const before = current(k);
      return out[k] !== (typeof before === 'string' ? before.trim() : '');
    });
    if (changed.length === 0) {
      toast('Already in the entry');
      onOpenChange(false);
      return;
    }
    const names = changed
      .map((k) => fields.find((f) => f.key === k)?.label.toLocaleLowerCase() ?? k)
      .join(', ');
    update.mutate(
      {
        id: entry.id,
        ...(summary !== undefined ? { summary } : {}),
        ...(Object.keys(fieldsPatch).length ? { fieldsPatch } : {}),
      },
      {
        onSuccess: () => {
          toast(`Added to ${entry.name}’s ${names}`);
          onOpenChange(false);
        },
        onError: toastError,
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Add to ${entry.name}`}
      width="w-[44rem]"
      description="Each item goes to the end of the field beside it. Nothing already there is changed."
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={picked.size === 0 || update.isPending} onClick={send}>
            Add to entry
          </Button>
        </>
      }
    >
      <ul className="max-h-[55vh] space-y-3 overflow-y-auto">
        {items.map((it, i) => (
          <li key={i} className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1.5"
              aria-label={`Include ${it.label || it.text}`}
              checked={picked.has(i)}
              onChange={(e) => {
                const next = new Set(picked);
                if (e.target.checked) next.add(i);
                else next.delete(i);
                setPicked(next);
              }}
            />
            <div className="min-w-0 flex-1 text-sm">
              {it.label && <div className="font-medium">{it.label}</div>}
              <div className="line-clamp-3 text-muted">{it.text}</div>
            </div>
            <Select
              aria-label={`Field for ${it.label || it.text}`}
              value={targets[i] ?? SUMMARY_TARGET}
              disabled={!picked.has(i)}
              onChange={(e) => {
                const next = [...targets];
                next[i] = e.target.value;
                setTargets(next);
              }}
              className="h-8 w-[14rem] shrink-0 py-0 text-sm"
            >
              {fields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </Select>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
