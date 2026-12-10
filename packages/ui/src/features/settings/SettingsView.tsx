import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Lock, RotateCcw, Trash2, Upload } from 'lucide-react';
import {
  TOKEN_GROUPS,
  TOKENS,
  defaultTokenValue,
  resolveTheme,
  themeSchema,
  type Theme,
  type TokenDef,
  type TokenGroup,
} from '@wb/core/shared';
import { useAppearance, usePreviewTheme } from '@/theme/runtime';
import { contrastProblems } from '@/theme/contrast';
import { BUNDLED_FONTS, fontLabel, listSystemFonts, systemFontStack } from '@/theme/fonts';
import { navigate } from '@/lib/route';
import { useLayout } from '@/lib/layout';
import { useBackHandler } from '@/lib/back';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { Input, Select } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { toast, toastError } from '@/components/ui/Toast';

/** Appearance: choose light and dark themes, and build your own. */
export function SettingsView() {
  const app = useAppearance();
  const [selectedId, setSelectedId] = useState(app.activeTheme.id);
  const selected = app.themes.find((t) => t.id === selectedId) ?? app.activeTheme;
  // Below the desktop layout: the list of themes, then one theme's editor in its place.
  const wide = useLayout().size === 'expanded';
  const [editing, setEditing] = useState(false);
  useBackHandler(!wide && editing, () => setEditing(false));
  const pick = (id: string) => {
    setSelectedId(id);
    setEditing(true);
  };

  if (!wide && editing) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="shrink-0 border-b bg-surface px-2 py-1">
          <Button variant="quiet" size="sm" onClick={() => setEditing(false)}>
            <ArrowLeft className="size-4" /> Themes
          </Button>
        </div>
        <ThemeEditor key={selected.id} theme={selected} onSelect={setSelectedId} />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0">
      <aside
        className={cn('flex shrink-0 flex-col bg-surface', wide ? 'w-[19rem] border-r' : 'w-full')}
      >
        <div className="border-b p-4">
          <h1 className="text-2xl">Appearance</h1>
          <p className="mt-1 text-sm text-muted">Applies to every world.</p>
          <div className="mt-4">
            <Segmented
              label="Color mode"
              value={app.preference}
              onChange={app.setPreference}
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
                { value: 'system', label: 'Match system' },
              ]}
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {(['light', 'dark'] as const).map((mode) => (
            <section key={mode} className="mb-4">
              <h2 className="px-2 pt-2 pb-1 font-ui text-sm font-medium text-muted">
                {mode === 'light' ? 'Light themes' : 'Dark themes'}
              </h2>
              {app.themes
                .filter((t) => t.mode === mode)
                .map((t) => (
                  <ThemeRow
                    key={t.id}
                    theme={t}
                    selected={t.id === selected.id}
                    inUse={(mode === 'light' ? app.lightTheme : app.darkTheme).id === t.id}
                    onSelect={() => pick(t.id)}
                  />
                ))}
            </section>
          ))}
          <ImportTheme onImported={(t) => pick(t.id)} />
        </div>
        <div className="border-t p-3">
          <Button variant="quiet" size="sm" onClick={() => navigate('/design')}>
            Open style guide
          </Button>
        </div>
      </aside>

      {wide && <ThemeEditor key={selected.id} theme={selected} onSelect={setSelectedId} />}
    </div>
  );
}

function ThemeRow({
  theme,
  selected,
  inUse,
  onSelect,
}: {
  theme: Theme;
  selected: boolean;
  inUse: boolean;
  onSelect: () => void;
}) {
  const t = resolveTheme(theme);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? 'true' : undefined}
      className={cn(
        'flex w-full items-center gap-3 rounded-control px-2 py-2 text-left transition-colors',
        selected ? 'bg-accent-soft' : 'hover:bg-bg',
      )}
    >
      <span
        aria-hidden
        className="flex h-8 w-12 shrink-0 items-end gap-0.5 overflow-hidden rounded-control border p-1"
        style={{ background: t.bg }}
      >
        <span className="h-full flex-1 rounded-[2px]" style={{ background: t.surface }} />
        <span className="h-3/5 w-1.5 rounded-[2px]" style={{ background: t.accent }} />
        <span className="h-2/5 w-1.5 rounded-[2px]" style={{ background: t.ink }} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 truncate font-medium">
          {theme.name}
          {theme.builtIn && <Lock className="size-3 text-muted" aria-label="Built in" />}
        </span>
        {inUse && <span className="text-xs text-accent">In use for {theme.mode} mode</span>}
      </span>
    </button>
  );
}

function ThemeEditor({ theme, onSelect }: { theme: Theme; onSelect: (id: string) => void }) {
  const app = useAppearance();
  const setDraft = usePreviewTheme((s) => s.setDraft);
  const [draft, setLocalDraft] = useState<Theme>(theme);
  const [group, setGroup] = useState<TokenGroup>('colors');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(theme);
  const resolved = useMemo(() => resolveTheme(draft), [draft]);
  const problems = contrastProblems(resolved);
  const inUse = (theme.mode === 'light' ? app.lightTheme : app.darkTheme).id === theme.id;

  // Show unsaved edits live across the whole app; drop the preview when leaving.
  useEffect(() => {
    setDraft(dirty ? draft : null);
  }, [draft, dirty, setDraft]);
  useEffect(() => () => setDraft(null), [setDraft]);

  const setToken = (key: string, value: string | null) => {
    setLocalDraft((d) => {
      const tokens = { ...d.tokens };
      if (value === null) delete tokens[key];
      else tokens[key] = value;
      return { ...d, tokens };
    });
  };

  const saveCustom = (themes: Theme[]) => app.updateAsync({ customThemes: themes });

  const save = async () => {
    try {
      await saveCustom(app.customThemes.map((t) => (t.id === draft.id ? draft : t)));
      toast(`Saved ${draft.name}`);
    } catch (e) {
      toastError(e);
    }
  };

  const duplicate = async () => {
    const copy: Theme = {
      ...draft,
      id: `custom-${crypto.randomUUID()}`,
      name: `${theme.name} copy`,
      builtIn: false,
    };
    try {
      await saveCustom([...app.customThemes, copy]);
      onSelect(copy.id);
    } catch (e) {
      toastError(e);
    }
  };

  const remove = async () => {
    const patch: Parameters<typeof app.update>[0] = {
      customThemes: app.customThemes.filter((t) => t.id !== theme.id),
    };
    if (app.lightTheme.id === theme.id) patch.lightThemeId = 'atlas';
    if (app.darkTheme.id === theme.id) patch.darkThemeId = 'night-chart';
    try {
      await app.updateAsync(patch);
      setConfirmDelete(false);
      onSelect(theme.mode === 'light' ? 'atlas' : 'night-chart');
    } catch (e) {
      toastError(e);
    }
  };

  const useTheme = () =>
    app.update(theme.mode === 'light' ? { lightThemeId: theme.id } : { darkThemeId: theme.id });

  const exportTheme = () => {
    const blob = new Blob([JSON.stringify({ ...draft, builtIn: false }, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${draft.name.replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'theme'}.theme.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const tokens = TOKENS.filter((t) => t.group === group);

  return (
    <section className="flex min-w-0 flex-1 flex-col" aria-label={`Edit ${theme.name}`}>
      <header className="flex flex-wrap items-center gap-3 border-b bg-surface px-6 py-3 max-sm:px-4">
        {theme.builtIn ? (
          <h2 className="text-xl">{theme.name}</h2>
        ) : (
          <Input
            aria-label="Theme name"
            value={draft.name}
            onChange={(e) => setLocalDraft({ ...draft, name: e.target.value })}
            className="h-9 w-[16rem] font-heading text-lg max-sm:w-full"
          />
        )}
        <span className="text-sm text-muted">
          {theme.mode === 'light' ? 'Light' : 'Dark'} theme
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2 max-sm:ml-0">
          {inUse ? (
            <span className="flex items-center gap-1 text-sm text-accent">
              <Check className="size-4" /> In use
            </span>
          ) : (
            <Button variant="secondary" size="sm" onClick={useTheme}>
              Use for {theme.mode} mode
            </Button>
          )}
          <Button variant="quiet" size="sm" onClick={duplicate}>
            <Copy className="size-3.5" /> Duplicate
          </Button>
          <Button variant="quiet" size="sm" onClick={exportTheme}>
            <Download className="size-3.5" /> Export
          </Button>
          {!theme.builtIn && (
            <Button variant="quiet" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-3.5" /> Delete
            </Button>
          )}
        </div>
      </header>

      {theme.builtIn && (
        <div className="flex flex-wrap items-center gap-3 border-b bg-accent-soft px-6 py-2.5 text-sm max-sm:px-4">
          <Lock className="size-4 text-accent" />
          Built-in themes can't be changed. Duplicate this one to make your own version.
          <Button size="sm" className="ml-auto" onClick={duplicate}>
            Duplicate to customize
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 max-md:flex-col">
        <nav
          aria-label="Setting groups"
          data-scroll-x
          className="w-[11rem] shrink-0 border-r p-2 max-md:flex max-md:w-auto max-md:gap-1 max-md:overflow-x-auto max-md:border-r-0 max-md:border-b max-md:[scrollbar-width:none]"
        >
          {TOKEN_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroup(g.id)}
              aria-current={group === g.id ? 'true' : undefined}
              className={cn(
                'block w-full rounded-control px-2.5 py-1.5 text-left max-md:w-auto max-md:shrink-0 max-md:whitespace-nowrap',
                group === g.id
                  ? 'bg-surface font-medium shadow-[0_0_0_1px_var(--wb-line)]'
                  : 'text-muted hover:text-ink',
              )}
            >
              {g.label}
            </button>
          ))}
        </nav>

        <div className="min-w-0 flex-1 overflow-y-auto px-4 sm:px-8 py-6">
          {group === 'colors' && problems.length > 0 && (
            <div role="status" className="mb-6 rounded-card border border-warning p-3 text-sm">
              <div className="font-medium">Some text may be hard to read</div>
              <ul className="mt-1 text-muted">
                {problems.map((p) => (
                  <li key={p.label}>
                    {p.label}: contrast {p.ratio.toFixed(1)} to 1, needs at least {p.min} to 1
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid max-w-[44rem] gap-5">
            {tokens.map((def) => (
              <TokenControl
                key={def.key}
                def={def}
                value={resolved[def.key]!}
                overridden={
                  draft.tokens[def.key] !== undefined &&
                  draft.tokens[def.key] !== defaultTokenValue(def, draft.mode)
                }
                disabled={theme.builtIn}
                onChange={(v) => setToken(def.key, v)}
                onReset={() => setToken(def.key, null)}
              />
            ))}
          </div>
          {group === 'manuscript' && <ManuscriptPreview />}
          {group === 'cards' && <CardPreview />}
        </div>
      </div>

      {!theme.builtIn && (
        <footer className="flex flex-wrap items-center gap-3 border-t bg-surface px-6 py-3 max-sm:px-4">
          <span className="text-sm text-muted">
            {dirty ? 'Unsaved changes are previewed across the app.' : 'All changes saved.'}
          </span>
          <div className="ml-auto flex gap-2">
            <Button variant="quiet" disabled={!dirty} onClick={() => setLocalDraft(theme)}>
              Discard changes
            </Button>
            <Button disabled={!dirty || !draft.name.trim()} onClick={save}>
              Save theme
            </Button>
          </div>
        </footer>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${theme.name}?`}
        description="The theme is removed from this computer. Export it first if you want to keep a copy."
        confirmLabel="Delete theme"
        onConfirm={remove}
      />
    </section>
  );
}

function TokenControl({
  def,
  value,
  overridden,
  disabled,
  onChange,
  onReset,
}: {
  def: TokenDef;
  value: string;
  overridden: boolean;
  disabled: boolean;
  onChange: (v: string) => void;
  onReset: () => void;
}) {
  const id = `token-${def.key}`;
  return (
    <div className="grid grid-cols-[13rem_1fr_2rem] items-center gap-4 max-sm:grid-cols-[1fr_2rem] max-sm:gap-x-2 max-sm:gap-y-1.5">
      <label htmlFor={id} className="max-sm:col-span-2">
        <div className="font-medium">{def.label}</div>
        {def.help && <div className="text-xs text-muted">{def.help}</div>}
      </label>
      <div>
        {def.kind === 'color' && (
          <ColorInput id={id} value={value} disabled={disabled} onChange={onChange} />
        )}
        {(def.kind === 'length' || def.kind === 'number') && (
          <RangeInput id={id} def={def} value={value} disabled={disabled} onChange={onChange} />
        )}
        {def.kind === 'font' && (
          <FontInput id={id} value={value} disabled={disabled} onChange={onChange} />
        )}
      </div>
      {overridden && !disabled ? (
        <Button
          variant="quiet"
          size="icon-sm"
          onClick={onReset}
          aria-label={`Reset ${def.label}`}
          title="Reset to default"
        >
          <RotateCcw className="size-3.5" />
        </Button>
      ) : (
        <span />
      )}
    </div>
  );
}

function ColorInput({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const [text, setText] = useState(value);
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    // The color changed elsewhere (picker, reset): show it in the text box too.
    setShown(value);
    setText(value);
  }
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label="Pick color"
        value={value.length === 4 ? `#${[...value.slice(1)].map((c) => c + c).join('')}` : value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-12 cursor-pointer rounded-control border bg-surface p-0.5 disabled:cursor-not-allowed"
      />
      <Input
        id={id}
        value={text}
        disabled={disabled}
        spellCheck={false}
        onChange={(e) => {
          setText(e.target.value);
          if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(e.target.value))
            onChange(e.target.value.toLowerCase());
        }}
        className="w-[7.5rem] font-ui tabular-nums"
      />
    </div>
  );
}

function RangeInput({
  id,
  def,
  value,
  disabled,
  onChange,
}: {
  id: string;
  def: TokenDef;
  value: string;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const unit = def.unit ?? '';
  const n = Number(value.slice(0, value.length - unit.length));
  const fmt = (x: number) => `${Number(x.toFixed(4))}${unit}`;
  return (
    <div className="flex items-center gap-3">
      <input
        id={id}
        type="range"
        min={def.min}
        max={def.max}
        step={def.step}
        value={n}
        disabled={disabled}
        onChange={(e) => onChange(fmt(Number(e.target.value)))}
        className="range flex-1"
      />
      <span className="w-[5.5rem] text-right text-sm text-muted tabular-nums">
        {unit === 'rem'
          ? `${Math.round(n * 16)} px`
          : def.key === 'ui-scale'
            ? `${Math.round(n * 100)}%`
            : fmt(n)}
      </span>
    </div>
  );
}

function FontInput({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  disabled: boolean;
  onChange: (v: string) => void;
}) {
  const [system, setSystem] = useState<string[] | null>(null);
  const bundled = BUNDLED_FONTS.some((f) => f.stack === value);
  const loadSystem = async () => {
    const fonts = await listSystemFonts();
    setSystem(fonts);
    if (fonts.length === 0) toast('Installed fonts could not be listed. Type a font name instead.');
  };
  return (
    <div className="flex flex-col gap-2">
      <Select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        style={{ fontFamily: value }}
      >
        <optgroup label="Included with the app">
          {BUNDLED_FONTS.map((f) => (
            <option key={f.stack} value={f.stack}>
              {f.label}
              {f.note ? ` (${f.note})` : ''}
            </option>
          ))}
        </optgroup>
        {system && system.length > 0 && (
          <optgroup label="Installed on this computer">
            {system.map((family) => (
              <option key={family} value={systemFontStack(family)}>
                {family}
              </option>
            ))}
          </optgroup>
        )}
        {!bundled && !system?.some((f) => systemFontStack(f) === value) && (
          <option value={value}>{fontLabel(value)}</option>
        )}
      </Select>
      {!disabled && (
        <div className="flex gap-2">
          {system === null && (
            <Button variant="quiet" size="sm" onClick={loadSystem}>
              Show installed fonts
            </Button>
          )}
          <CustomFont onPick={onChange} />
        </div>
      )}
    </div>
  );
}

function CustomFont({ onPick }: { onPick: (stack: string) => void }) {
  const [name, setName] = useState('');
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onPick(systemFontStack(name));
        setName('');
      }}
    >
      <Input
        aria-label="Font name"
        placeholder="Or type a font name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="h-7 w-[12rem] text-sm"
      />
      <Button type="submit" variant="quiet" size="sm" disabled={!name.trim()}>
        Use
      </Button>
    </form>
  );
}

function ImportTheme({ onImported }: { onImported: (t: Theme) => void }) {
  const app = useAppearance();
  const input = useRef<HTMLInputElement>(null);
  const onFile = async (file: File) => {
    try {
      const parsed = themeSchema.parse(JSON.parse(await file.text()));
      const theme: Theme = { ...parsed, id: `custom-${crypto.randomUUID()}`, builtIn: false };
      await app.updateAsync({ customThemes: [...app.customThemes, theme] });
      toast(`Imported ${theme.name}`);
      onImported(theme);
    } catch {
      toastError(new Error('That file is not a theme exported from this app.'));
    }
  };
  return (
    <div className="px-2">
      <Button variant="quiet" size="sm" onClick={() => input.current?.click()}>
        <Upload className="size-3.5" /> Import theme
      </Button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}

function ManuscriptPreview() {
  return (
    <div className="mt-8 max-w-[44rem] rounded-panel border bg-surface px-4 sm:px-10 py-5 sm:py-8">
      <div className="prose-manuscript">
        <p>
          The salt road ran white beneath the moon, and{' '}
          <span className="entity-mention">Ysolde Varr</span> walked it without a lantern. Behind
          her, the bells of <span className="entity-detected">Caer Linnet</span> were still counting
          the hour.
        </p>
        <p>She did not look back. A Tidewright learns early that the sea keeps its own time.</p>
      </div>
    </div>
  );
}

function CardPreview() {
  return (
    <div className="mt-8 flex flex-wrap gap-4">
      {['Ysolde Varr', 'Caer Linnet'].map((name, i) => (
        <div
          key={name}
          className="flex w-card min-h-[var(--wb-card-min-height)] flex-col rounded-card border bg-surface p-[var(--wb-card-padding)]"
        >
          <div className="flex items-center gap-3">
            <span
              className={cn(
                'flex size-[var(--wb-card-image)] items-center justify-center bg-accent-soft font-heading text-accent',
                i === 0 ? 'rounded-full' : 'rounded-control',
              )}
            >
              {name[0]}
            </span>
            <div>
              <div className="font-heading text-lg">{name}</div>
              <div className="text-sm text-muted">{i === 0 ? 'Character' : 'Settlement'}</div>
            </div>
          </div>
          <p className="mt-3 text-sm">A preview of how title cards look with these settings.</p>
        </div>
      ))}
    </div>
  );
}
