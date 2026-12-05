import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  underlines,
  withEntryUnderline,
  withTypeHighlight,
  type Entry,
  type WorldHighlights,
} from '@wb/core/shared';
import {
  useEntries,
  useHiddenTypes,
  useHighlights,
  useSetHighlights,
  useTemplates,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { toastError } from '@/components/ui/Toast';

/** Switch one entry's manuscript underline on or off, from wherever the entry is shown. */
export function useEntryUnderline() {
  const highlights = useHighlights();
  const save = useSetHighlights();
  return {
    isOn: (e: Pick<Entry, 'id' | 'type'>) => underlines(highlights, e.id, e.type),
    /** Whether the entry itself (rather than its whole type) was switched off. */
    entryOff: (id: string) => highlights.offEntries.includes(id),
    set: (id: string, on: boolean) =>
      save.mutate(withEntryUnderline(highlights, id, on), { onError: toastError }),
  };
}

/** The theme's color for detected names, as #rrggbb for the color picker. */
function themeDetectColor(): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--wb-detect').trim();
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx || !value) return '';
  ctx.fillStyle = value;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return '#' + [r, g, b].map((n) => (n ?? 0).toString(16).padStart(2, '0')).join('');
}

/**
 * How the manuscript marks codex names in this world: the master switch, a color and an
 * on/off switch per entry type, and the single names the writer asked not to underline.
 */
export function HighlightSettings({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { detectNames, setDetectNames } = useUi();
  const highlights = useHighlights();
  const save = useSetHighlights();
  const templates = useTemplates();
  const entries = useEntries();
  const hidden = useHiddenTypes();
  // Read when the dialog opens, so it follows the current theme.
  const [fallback, setFallback] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setFallback(themeDetectColor());
  }

  const change = (next: WorldHighlights) => save.mutate(next, { onError: toastError });

  const types = (templates.data ?? []).filter((t) => !hidden.has(t.type));
  const offEntries = useMemo(
    () =>
      highlights.offEntries
        .map((id) => entries.data?.find((e) => e.id === id))
        .filter((e): e is Entry => !!e)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [highlights.offEntries, entries.data],
  );
  const label = (type: string) => types.find((t) => t.type === type)?.label ?? type;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Name highlighting"
      description="How names from the codex are marked while you write. Colors and switches belong to this world."
      width="w-[34rem]"
    >
      <label className="flex items-start gap-3 rounded-card border bg-surface p-3">
        <input
          type="checkbox"
          className="mt-1"
          checked={detectNames}
          onChange={(e) => setDetectNames(e.target.checked)}
        />
        <span>
          <span className="block font-medium">Underline names the editor recognizes</span>
          <span className="block text-sm text-muted">
            Names and aliases of codex entries that aren’t linked yet get a dotted underline. Linked
            names are always shown.
          </span>
        </span>
      </label>

      <h3 className="mt-5 mb-2 font-ui text-sm font-medium text-muted">By entry type</h3>
      <ul className={detectNames ? '' : 'opacity-60'}>
        {types.map((t) => {
          const setting = highlights.types[t.type];
          const color = setting?.color;
          const on = !setting?.off;
          return (
            <li key={t.type} className="flex items-center gap-3 border-b py-2 last:border-b-0">
              <input
                type="color"
                aria-label={`Color for ${t.plural}`}
                value={color ?? fallback}
                onChange={(e) =>
                  change(withTypeHighlight(highlights, t.type, { color: e.target.value }))
                }
                className="h-8 w-10 shrink-0 cursor-pointer rounded-control border bg-surface p-0.5"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{t.plural}</span>
                <span className="block text-xs text-muted">
                  {color ? 'Custom color' : 'Theme color'}
                </span>
              </span>
              <span
                className="font-manuscript"
                style={color ? ({ '--entity-color': color } as React.CSSProperties) : undefined}
              >
                <span
                  className="entity-detected"
                  style={on ? undefined : { textDecoration: 'none' }}
                >
                  {t.label}
                </span>
              </span>
              {color ? (
                <Button
                  variant="quiet"
                  size="icon"
                  aria-label={`Use the theme color for ${t.plural}`}
                  title="Use the theme color"
                  onClick={() =>
                    change(withTypeHighlight(highlights, t.type, { color: undefined }))
                  }
                >
                  <RotateCcw className="size-3.5" />
                </Button>
              ) : (
                <span aria-hidden className="w-9" />
              )}
              <label className="flex w-[6.5rem] items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) =>
                    change(withTypeHighlight(highlights, t.type, { off: !e.target.checked }))
                  }
                />
                Underline
              </label>
            </li>
          );
        })}
      </ul>

      <h3 className="mt-5 mb-2 font-ui text-sm font-medium text-muted">Names not underlined</h3>
      {offEntries.length === 0 ? (
        <p className="text-sm text-muted">
          None. To stop underlining one name, hover it in your text and choose “Don’t underline”, or
          right-click its card in the codex.
        </p>
      ) : (
        <ul>
          {offEntries.map((e) => (
            <li key={e.id} className="flex items-center gap-3 border-b py-1.5 last:border-b-0">
              <span className="min-w-0 flex-1 truncate">{e.name}</span>
              <span className="text-sm text-muted">{label(e.type)}</span>
              <Button
                variant="quiet"
                size="sm"
                onClick={() => change(withEntryUnderline(highlights, e.id, true))}
              >
                Underline again
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
