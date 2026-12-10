import { useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import {
  chapterNumbers,
  chapterNumberText,
  cleanTitle,
  CURRENT,
  sortDrafts,
  type BinderBook,
  type BookDraftFull,
} from '@wb/core/shared';
import { get } from '@/lib/api';
import { useDrafts } from '@/lib/queries';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { FieldRow, Select } from '@/components/ui/Field';

export interface VersionChoice {
  /** "current" or a saved draft's id. */
  version: string;
  /** Chapter id → version, for chapters taken from a different version. */
  mix: Record<string, string>;
}

/** The query parameters for an export of this choice; empty for the plain current draft. */
export function versionParams(choice: VersionChoice): Record<string, string> {
  const mix = Object.fromEntries(
    Object.entries(choice.mix).filter(([, ref]) => ref !== choice.version),
  );
  return {
    ...(choice.version !== CURRENT ? { version: choice.version } : {}),
    ...(Object.keys(mix).length ? { mix: JSON.stringify(mix) } : {}),
  };
}

/**
 * Which version of the book to export: the current draft, a saved draft, or chapter by
 * chapter from different ones. Hidden away when the book has no saved drafts.
 */
export function VersionPicker({
  book,
  value,
  onChange,
}: {
  book: BinderBook;
  value: VersionChoice;
  onChange: (v: VersionChoice) => void;
}) {
  const list = useDrafts(book.id).data;
  const drafts = useMemo(() => sortDrafts(list ?? []), [list]);
  const [mixing, setMixing] = useState(Object.keys(value.mix).length > 0);
  // Full drafts are only needed to mix chapters (and to list a draft's chapters).
  const full = useQueries({
    queries: drafts.map((d) => ({
      queryKey: ['draft', d.id] as const,
      queryFn: () => get<BookDraftFull>(`/drafts/${d.id}`),
      staleTime: Infinity,
      enabled: mixing,
    })),
  });

  if (!drafts.length) return null;

  const byId = new Map(
    full
      .map((q) => q.data)
      .filter((d) => !!d)
      .map((d) => [d!.id, d!]),
  );
  type Version = {
    ref: string;
    name: string;
    chapters: { id: string; title: string; numbered: boolean }[] | undefined;
  };
  const versions: Version[] = [
    { ref: CURRENT, name: 'Current draft', chapters: book.chapters },
    ...drafts.map((d) => ({
      ref: d.id,
      name:
        d.kind === 'final'
          ? `★ ${d.name}`
          : d.kind === 'backup'
            ? `${d.name} (automatic copy)`
            : d.name,
      chapters: byId.get(d.id)?.snapshot.chapters,
    })),
  ];
  const base = versions.find((v) => v.ref === value.version) ?? versions[0]!;
  const baseChapters = base.chapters ?? [];
  const numbers = chapterNumbers(baseChapters);
  const label = (c: { id: string; title: string }) => {
    const num = chapterNumberText(numbers.get(c.id) ?? null, 'digits');
    const title = cleanTitle(c.title);
    return num && title ? `${num} · ${title}` : num || title || 'Untitled chapter';
  };
  const changed = Object.entries(value.mix).filter(([, ref]) => ref !== value.version).length;

  return (
    <div className="mt-4">
      <FieldRow
        label="Version"
        help={
          value.version === CURRENT
            ? 'What you’re writing now.'
            : 'A saved draft, exactly as it was. Title page and copyright come from the book’s current details.'
        }
      >
        {(id) => (
          <Select
            id={id}
            value={value.version}
            onChange={(e) => onChange({ version: e.target.value, mix: {} })}
          >
            {versions.map((v) => (
              <option key={v.ref} value={v.ref}>
                {v.name}
              </option>
            ))}
          </Select>
        )}
      </FieldRow>

      <button
        type="button"
        aria-expanded={mixing}
        onClick={() => setMixing((m) => !m)}
        className="mt-2 flex items-center gap-1 text-sm text-accent hover:underline"
      >
        <ChevronRight className={cn('size-3.5 transition-transform', mixing && 'rotate-90')} />
        Mix chapters from different drafts
        {changed > 0 && ` (${changed} mixed)`}
      </button>

      {mixing && (
        <div className="mt-2 rounded-card border bg-surface p-2">
          {base.chapters === undefined ? (
            <p className="p-2 text-sm text-muted" aria-busy="true">
              Loading drafts…
            </p>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">Which version each chapter comes from</caption>
              <tbody>
                {baseChapters.map((c) => {
                  const ref = value.mix[c.id] ?? value.version;
                  const choices = versions.filter((v) => v.chapters?.some((o) => o.id === c.id));
                  return (
                    <tr key={c.id} className={cn(ref !== value.version && 'bg-accent-soft')}>
                      <td className="max-w-0 truncate px-2 py-1">{label(c)}</td>
                      <td className="w-[13rem] px-1 py-1">
                        <Select
                          aria-label={`Version of ${label(c)}`}
                          value={ref}
                          onChange={(e) =>
                            onChange({ ...value, mix: { ...value.mix, [c.id]: e.target.value } })
                          }
                          className="h-7 py-0 text-sm"
                        >
                          {choices.map((v) => (
                            <option key={v.ref} value={v.ref}>
                              {v.name}
                            </option>
                          ))}
                        </Select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <div className="flex items-center justify-between px-2 pt-1.5 text-xs text-muted max-sm:flex-wrap max-sm:gap-y-2">
            <span>Chapters and their order follow the version above.</span>
            <Button
              variant="quiet"
              size="sm"
              disabled={!changed}
              onClick={() => onChange({ ...value, mix: {} })}
            >
              Reset
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
