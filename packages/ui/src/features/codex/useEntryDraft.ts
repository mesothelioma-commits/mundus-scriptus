import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Entry } from '@wb/core/shared';
import { patch } from '@/lib/api';
import { keys, type EntryDetail } from '@/lib/queries';
import { toastError } from '@/components/ui/Toast';

type Editable = Pick<
  Entry,
  'name' | 'aliases' | 'summary' | 'fields' | 'tags' | 'parentId' | 'image' | 'type'
> & { fieldsPatch: Record<string, unknown> };

/** Edit an entry locally and save shortly after each change. */
export function useEntryDraft(entry: Entry) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Entry>(entry);
  const [saving, setSaving] = useState(false);
  const pending = useRef<Partial<Editable>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const body = pending.current;
    if (!Object.keys(body).length) return;
    pending.current = {};
    if (body.name !== undefined && !body.name.trim()) return; // never save an empty name
    setSaving(true);
    try {
      const saved = await patch<Entry>(`/entries/${entry.id}`, body);
      qc.setQueryData<EntryDetail>(keys.entry(entry.id), (d) => (d ? { ...d, entry: saved } : d));
      void qc.invalidateQueries({ queryKey: ['entries'] });
      void qc.invalidateQueries({ queryKey: ['search'] });
      void qc.invalidateQueries({ queryKey: ['magic'] });
      void qc.invalidateQueries({ queryKey: ['timeline'] });
      void qc.invalidateQueries({ queryKey: ['economy'] });
      void qc.invalidateQueries({ queryKey: ['governments'] });
      void qc.invalidateQueries({ queryKey: ['settlements'] });
      void qc.invalidateQueries({ queryKey: ['technology'] });
    } catch (e) {
      toastError(e);
    } finally {
      setSaving(false);
    }
  }, [entry.id, qc]);

  const update = useCallback(
    (changes: Partial<Editable>, { immediate = false } = {}) => {
      setDraft((d) => ({ ...d, ...changes }));
      pending.current = { ...pending.current, ...changes };
      if (timer.current) clearTimeout(timer.current);
      if (immediate) void flush();
      else timer.current = setTimeout(() => void flush(), 600);
    },
    [flush],
  );

  const setField = useCallback(
    (key: string, value: unknown) => {
      // Send only the changed field: the server merges it, so another editor open on the
      // same entry (a tool panel beside the codex view) can't be overwritten by this one.
      pending.current = {
        ...pending.current,
        fieldsPatch: { ...pending.current.fieldsPatch, [key]: value === undefined ? null : value },
      };
      setDraft((d) => ({ ...d, fields: { ...d.fields, [key]: value } }));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 600);
    },
    [flush],
  );

  // Save anything outstanding when the editor closes.
  useEffect(() => () => void flush(), [flush]);

  return { draft, update, setField, saving, flush };
}
