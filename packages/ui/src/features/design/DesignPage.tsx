import { useEffect, useState, type ReactNode } from 'react';
import type { EntryShape, ModePreference } from '@wb/core/shared';
import { navigate } from '@/lib/route';
import { useAppearance } from '@/theme/runtime';
import { Button } from '@/components/ui/Button';
import { Portrait } from '@/components/ui/Portrait';
import { Segmented } from '@/components/ui/Segmented';
import { Tag } from '@/components/ui/Tag';

/**
 * Style guide at /design: every token and core component on one page, in real content,
 * so the visual direction can be judged before real screens are built.
 */
export function DesignPage() {
  const resolved = useResolvedTheme();

  return (
    <div className="min-h-full bg-bg text-ink">
      <TopBar />
      <main className="mx-auto max-w-[76rem] px-10 pb-24">
        <Hero />
        <Section
          title="Color"
          note={`Showing the ${resolved} theme. Every value is a token you can change.`}
        >
          <Palette key={resolved} />
        </Section>
        <Section
          title="Type"
          note="Literata for writing and headings, Schibsted Grotesk for the interface."
        >
          <TypeSpecimen />
        </Section>
        <Section title="Controls" note="Buttons, fields and tags share the small control radius.">
          <Controls />
        </Section>
        <Section
          title="Title cards"
          note="Card size, padding, image size and corner radius are all adjustable. The image shape tells you the entry type."
        >
          <Cards />
        </Section>
        <Section
          title="Spacing and shape"
          note="One density setting drives the spacing scale. Corners get rounder as surfaces get larger."
        >
          <Scale />
        </Section>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ chrome */

function TopBar() {
  const { preference, setPreference } = useAppearance();
  return (
    <header className="sticky top-0 z-10 border-b bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-[76rem] items-center justify-between px-10 py-3">
        <div className="flex items-baseline gap-3">
          <span className="font-heading text-xl italic">Mundus Scriptus</span>
          <span className="text-sm text-muted">Style guide</span>
        </div>
        <div className="flex items-center gap-4">
          <Segmented<ModePreference>
            label="Theme"
            value={preference}
            onChange={setPreference}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'System' },
            ]}
          />
          <Button variant="quiet" onClick={() => navigate('/')}>
            Back to app
          </Button>
        </div>
      </div>
    </header>
  );
}

function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[14rem_1fr] gap-10 border-t py-14">
      <div>
        <h2 className="text-2xl">{title}</h2>
        <p className="mt-3 text-sm text-muted">{note}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/* -------------------------------------------------------------------- hero */

function Hero() {
  return (
    <section className="py-16">
      <article className="rounded-panel border bg-surface px-16 py-14">
        <p className="text-sm text-muted">Chapter 3</p>
        <h1
          className="mt-2 text-hero tracking-tight"
          style={{ fontVariationSettings: '"opsz" 72' }}
        >
          The Salt Road
        </h1>
        <div className="mt-10 flex items-start justify-between gap-12">
          <div className="prose-manuscript">
            <p>
              The salt road ran white beneath the moon, and{' '}
              <span className="entity-mention" aria-describedby="hero-card">
                Ysolde Varr
              </span>{' '}
              walked it without a lantern. Behind her, the bells of{' '}
              <span className="entity-detected" title="Known place: Caer Linnet. Click to link.">
                Caer Linnet
              </span>{' '}
              were still counting the hour: eleven, twelve, and then one more, which no bell in the
              city had any right to ring.
            </p>
            <p>
              She did not look back. A <span className="entity-mention">Tidewright</span> learns
              early that the sea keeps its own time, and that it rarely agrees with anyone
              else&rsquo;s. The road would take her to the cliffs by dawn, if the tide allowed it.
            </p>
          </div>
          <HoverCard />
        </div>
      </article>

      <StatusBarSample />

      <dl className="mt-6 flex gap-8 text-sm text-muted">
        <div className="flex items-center gap-2">
          <span className="entity-mention text-base">Linked</span>
          <dd>entry you mentioned with @</dd>
        </div>
        <div className="flex items-center gap-2">
          <span className="entity-detected text-base text-ink">Detected</span>
          <dd>known name, not linked yet</dd>
        </div>
      </dl>
    </section>
  );
}

function HoverCard() {
  return (
    <aside
      id="hero-card"
      role="tooltip"
      className="hover-card-reveal mt-1 w-[19rem] shrink-0 rounded-card border bg-raised p-4 shadow-pop"
    >
      <div className="flex gap-3">
        <Portrait shape="circle" name="Ysolde Varr" />
        <div className="min-w-0">
          <div className="font-heading text-lg">Ysolde Varr</div>
          <div className="text-sm text-muted">Character in Salt Coast</div>
        </div>
      </div>
      <p className="mt-3 text-sm">
        Exiled tide-reader from the Brine Court. Hears the hours the sea keeps, and is never wrong
        about the tide.
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">Age</dt>
        <dd>34</dd>
        <dt className="text-muted">Magic</dt>
        <dd>Tidewright, third circle</dd>
        <dt className="text-muted">First seen</dt>
        <dd>Chapter 1, The Drowned Bell</dd>
      </dl>
      <div className="mt-4 flex gap-2">
        <Button size="sm">Open in panel</Button>
        <Button size="sm" variant="quiet">
          Edit
        </Button>
      </div>
    </aside>
  );
}

function StatusBarSample() {
  return (
    <div className="mt-6 flex h-[var(--wb-statusbar-height)] items-center gap-6 rounded-control border bg-panel px-4 text-xs text-muted">
      <span>Scene: 1,284 words</span>
      <span className="flex items-center gap-2">
        <ProgressRing value={812 / 1500} />
        Today: 812 of 1,500
      </span>
      <span className="ml-auto flex items-center gap-1.5">
        <span aria-hidden className="size-1.5 rounded-full bg-success" />
        Saved
      </span>
    </div>
  );
}

function ProgressRing({ value }: { value: number }) {
  const r = 6;
  const c = 2 * Math.PI * r;
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <circle cx="8" cy="8" r={r} fill="none" stroke="var(--wb-line)" strokeWidth="2.5" />
      <circle
        cx="8"
        cy="8"
        r={r}
        fill="none"
        stroke="var(--wb-accent)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={`${c * value} ${c}`}
        transform="rotate(-90 8 8)"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------- color */

const SWATCHES: { token: string; name: string; use: string }[] = [
  { token: '--wb-bg', name: 'Vellum', use: 'App background' },
  { token: '--wb-surface', name: 'Leaf', use: 'Pages and cards' },
  { token: '--wb-panel', name: 'Binding', use: 'Sidebars' },
  { token: '--wb-ink', name: 'Iron ink', use: 'Text' },
  { token: '--wb-muted', name: 'Graphite', use: 'Secondary text' },
  { token: '--wb-line', name: 'Contour', use: 'Borders' },
  { token: '--wb-accent', name: 'Verdigris', use: 'Actions and links' },
  { token: '--wb-detect', name: 'Ochre wash', use: 'Detected names' },
];

const STATUS: { token: string; name: string }[] = [
  { token: '--wb-success', name: 'Saved' },
  { token: '--wb-warning', name: 'Unsaved' },
  { token: '--wb-danger', name: 'Delete' },
];

function Palette() {
  return (
    <div>
      <div className="grid grid-cols-4 gap-x-5 gap-y-8">
        {SWATCHES.map((s) => (
          <figure key={s.token}>
            <div
              className="h-24 rounded-card border"
              style={{ background: `var(${s.token})` }}
              aria-hidden
            />
            <figcaption className="mt-2">
              <div className="font-medium">{s.name}</div>
              <div className="text-sm text-muted">{s.use}</div>
              <div className="mt-1 text-xs text-muted tabular-nums">{readToken(s.token)}</div>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="mt-10 flex gap-6">
        {STATUS.map((s) => (
          <div key={s.token} className="flex items-center gap-2 text-sm">
            <span className="size-3 rounded-full" style={{ background: `var(${s.token})` }} />
            {s.name}
            <span className="text-xs text-muted">{readToken(s.token)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- type */

function TypeSpecimen() {
  return (
    <div className="space-y-10">
      <div>
        <div
          className="font-heading text-display font-medium"
          style={{ fontVariationSettings: '"opsz" 48' }}
        >
          Book Two: The Drowned Kingdoms
        </div>
        <div className="mt-3 font-heading text-2xl font-medium">Part one heading</div>
        <div className="mt-2 font-heading text-xl font-medium">Chapter heading</div>
        <div className="mt-2 font-heading text-lg font-medium">Scene or section heading</div>
      </div>

      <div className="prose-manuscript">
        <p>
          Manuscript text is set at {Math.round(parseFloat(readToken('--wb-ms-size')) * 16)} px with
          generous leading and a line length near sixty-six characters, the range long-form readers
          settle into. Paragraphs after the first are indented rather than spaced, as in a printed
          novel.
        </p>
        <p>
          <em>Italics carry thought and emphasis</em>, numbers sit in old-style figures like 1042
          and 1187, and dialogue stays easy on the eye: &ldquo;The tide is wrong,&rdquo; she said.
        </p>
      </div>

      <div className="grid grid-cols-[6rem_1fr] items-baseline gap-x-6 gap-y-3 border-t pt-8">
        <span className="text-xs text-muted">Medium 16</span>
        <span className="text-md font-medium">Codex entry titles and dialog headings</span>
        <span className="text-xs text-muted">Regular 14</span>
        <span className="text-base">Interface text: menus, fields, panel content</span>
        <span className="text-xs text-muted">Regular 13</span>
        <span className="text-sm text-muted">Secondary details and descriptions</span>
        <span className="text-xs text-muted">Regular 12</span>
        <span className="text-xs text-muted">Status bar, timestamps, counts</span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- controls */

function Controls() {
  const [tab, setTab] = useState('overview');
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <Button>Create entry</Button>
        <Button variant="secondary">Add relation</Button>
        <Button variant="quiet">Cancel</Button>
        <Button variant="danger">Delete entry</Button>
        <Button disabled>Saving…</Button>
      </div>

      <div className="grid max-w-[36rem] grid-cols-2 gap-4">
        <label className="block">
          <span className="text-sm font-medium">Name</span>
          <input className="field mt-1.5" defaultValue="Caer Linnet" />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Type</span>
          <select className="field mt-1.5" defaultValue="settlement">
            <option value="settlement">Settlement</option>
            <option value="region">Region</option>
            <option value="landmark">Landmark</option>
          </select>
        </label>
        <label className="col-span-2 block">
          <span className="text-sm font-medium">Search the codex</span>
          <input className="field mt-1.5" placeholder="Characters, places, magic…" />
          <span className="mt-1.5 block text-xs text-muted">
            Searches names, aliases and every field.
          </span>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Tag>Protagonist</Tag>
        <Tag>Salt Coast</Tag>
        <Tag>Tidewright</Tag>
        <Tag tone="accent">Point of view</Tag>
      </div>

      <Segmented
        label="Entry sections"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'relations', label: 'Relations' },
          { value: 'appears', label: 'Appears in' },
        ]}
      />
    </div>
  );
}

/* ------------------------------------------------------------------- cards */

function Cards() {
  return (
    <div className="flex flex-wrap gap-5">
      <TitleCard
        shape="circle"
        kind="Character"
        name="Ysolde Varr"
        summary="Exiled tide-reader from the Brine Court."
        meta={['Age 34', '12 scenes']}
      />
      <TitleCard
        shape="square"
        kind="Port city"
        name="Caer Linnet"
        summary="Bell-city on the Salt Coast, built on drowned foundations."
        meta={['Pop. 41,000', 'Salt Coast']}
      />
      <TitleCard
        shape="diamond"
        kind="School of magic"
        name="Tidewright"
        summary="Reads and bends the sea's hours. Every working costs a memory."
        meta={['Hard magic', '7 circles']}
      />
    </div>
  );
}

function TitleCard(props: {
  shape: EntryShape;
  kind: string;
  name: string;
  summary: string;
  meta: string[];
}) {
  return (
    <button
      type="button"
      className="flex w-card min-h-[var(--wb-card-min-height)] flex-col rounded-card border bg-surface p-[var(--wb-card-padding)] text-left transition-colors hover:border-line-strong"
    >
      <div className="flex items-center gap-3">
        <Portrait shape={props.shape} name={props.name} />
        <div className="min-w-0">
          <div className="truncate font-heading text-lg">{props.name}</div>
          <div className="text-sm text-muted">{props.kind}</div>
        </div>
      </div>
      <p className="mt-3 text-sm">{props.summary}</p>
      <div className="mt-auto flex gap-4 pt-3 text-xs text-muted">
        {props.meta.map((m) => (
          <span key={m}>{m}</span>
        ))}
      </div>
    </button>
  );
}

/* ------------------------------------------------------------------- scale */

function Scale() {
  const steps = [1, 2, 3, 4, 6, 8, 12, 16];
  return (
    <div className="grid grid-cols-2 gap-12">
      <div className="space-y-2">
        {steps.map((n) => (
          <div key={n} className="flex items-center gap-4 text-xs text-muted">
            <span className="w-6 tabular-nums">{n}</span>
            <span
              className="h-2.5 rounded-full bg-accent"
              style={{ width: `calc(var(--spacing) * ${n})` }}
            />
          </div>
        ))}
      </div>
      <div className="flex items-end gap-6">
        {[
          { cls: 'rounded-control', label: 'Controls', size: 'size-14' },
          { cls: 'rounded-card', label: 'Cards', size: 'size-20' },
          { cls: 'rounded-panel', label: 'Panels', size: 'size-28' },
        ].map((r) => (
          <figure key={r.label} className="text-center">
            <div className={`${r.size} ${r.cls} border-2 border-line-strong bg-surface`} />
            <figcaption className="mt-2 text-sm text-muted">{r.label}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- helpers */

function readToken(name: string): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (raw.startsWith('color-mix')) return 'mixed from accent';
  return raw;
}

/** Re-render when the effective light/dark theme changes (including "System"). */
function useResolvedTheme() {
  const get = () => document.documentElement.dataset.theme ?? 'light';
  const [theme, setTheme] = useState(get);
  useEffect(() => {
    const obs = new MutationObserver(() => setTheme(get()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);
  return theme;
}
