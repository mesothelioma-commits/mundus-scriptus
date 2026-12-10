import { useState } from 'react';
import { ArrowLeft, Pin, PinOff, Search, X } from 'lucide-react';
import type { Entry, EntryTemplate } from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import {
  useComments,
  useEntries,
  useHiddenTypes,
  useSearch,
  useTemplates,
  useToolsOff,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { useLayout } from '@/lib/layout';
import { Button } from '@/components/ui/Button';
import { Portrait } from '@/components/ui/Portrait';
import { ResizeHandle } from '@/components/ui/ResizeHandle';
import { EntryDetail } from '@/features/codex/EntryDetail';
import { useSceneEntities } from './sceneEntities';
import { Segmented } from '@/components/ui/Segmented';
import { CommentsPanel } from '@/features/comments/CommentsPanel';
import { PlanPanel } from '@/features/brainstorm/scene/PlanPanel';

/** Everything about the world, one glance from the manuscript. */
export function ReferencePanel({
  worldId,
  inSheet = false,
}: {
  worldId: string;
  /** Shown inside a sheet on small screens: fills it, no width or resize handle of its own. */
  inSheet?: boolean;
}) {
  const {
    panelEntryId,
    showInPanel,
    pins,
    togglePin,
    area,
    panelTab,
    setPanelTab,
    panelWidth,
    setPanelWidth,
  } = useUi();
  const { fold, size } = useLayout();
  const openComments = (useComments().data ?? []).filter((c) => !c.resolved).length;
  const planOn = !useToolsOff().disabled.includes('brainstorm');
  const tab = area !== 'manuscript' || (panelTab === 'plan' && !planOn) ? 'reference' : panelTab;
  const entries = useEntries();
  const templates = useTemplates();
  const sceneIds = useSceneEntities((s) => s.ids);
  const [q, setQ] = useState('');
  const search = useSearch(q.trim(), 'entry');
  const pinned = pins[worldId] ?? [];
  const hidden = useHiddenTypes();
  const byId = (id: string) => entries.data?.find((e) => e.id === id);
  const tpl = (type: string) => templates.data?.find((t) => t.type === type);

  const open = (id: string) => {
    showInPanel(id);
    setQ('');
  };

  return (
    <aside
      aria-label="Reference panel"
      className={
        inSheet
          ? 'flex h-full min-h-[60dvh] flex-col bg-panel'
          : 'relative flex w-panel shrink-0 flex-col border-l bg-panel'
      }
      style={
        inSheet
          ? undefined
          : fold && size !== 'expanded'
            ? // A foldable opened flat: the panel fills the second screen.
              { width: `calc(100vw - ${fold.end}px)`, maxWidth: 'none' }
            : panelWidth
              ? { width: panelWidth, maxWidth: '35vw' }
              : undefined
      }
    >
      {!inSheet && !fold && (
        <ResizeHandle
          label="Resize reference panel"
          side="left"
          width={panelWidth}
          min={224}
          max={640}
          onChange={setPanelWidth}
          onReset={() => setPanelWidth(null)}
        />
      )}
      {area === 'manuscript' && (
        <div className="border-b px-2 pt-2 pb-2">
          <Segmented
            label="Side panel"
            value={tab}
            onChange={setPanelTab}
            className="w-full [&>button]:flex-1"
            options={[
              { value: 'reference', label: 'Reference' },
              {
                value: 'comments',
                label: openComments ? `Comments (${openComments})` : 'Comments',
              },
              ...(planOn ? [{ value: 'plan' as const, label: 'Plan' }] : []),
            ]}
          />
        </div>
      )}
      {tab === 'plan' ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <PlanPanel />
        </div>
      ) : tab === 'comments' ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <CommentsPanel />
        </div>
      ) : (
        <>
          <div className="border-b p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
              <input
                aria-label="Search the codex"
                placeholder="Search the codex"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="field h-8 pl-8"
              />
              {q && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQ('')}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {q.trim() ? (
              <section className="p-2">
                {search.data?.length === 0 && (
                  <p className="px-2 py-3 text-sm text-muted">No entries match “{q}”.</p>
                )}
                <ul>
                  {search.data?.map((hit) => {
                    const e = byId(hit.id);
                    if (!e || hidden.has(e.type)) return null;
                    return (
                      <li key={hit.id}>
                        <EntryRow
                          entry={e}
                          template={tpl(e.type)}
                          onClick={() => open(e.id)}
                          snippet={hit.snippet}
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : panelEntryId ? (
              <div>
                <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-panel px-2 py-1.5 max-sm:flex-wrap max-sm:gap-y-2">
                  <Button variant="quiet" size="sm" onClick={() => showInPanel(null)}>
                    <ArrowLeft className="size-4" /> Back
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    aria-pressed={pinned.includes(panelEntryId)}
                    onClick={() => togglePin(worldId, panelEntryId)}
                  >
                    {pinned.includes(panelEntryId) ? (
                      <>
                        <PinOff className="size-3.5" /> Unpin
                      </>
                    ) : (
                      <>
                        <Pin className="size-3.5" /> Pin
                      </>
                    )}
                  </Button>
                </div>
                <EntryDetail
                  key={panelEntryId}
                  id={panelEntryId}
                  compact
                  onDeleted={() => showInPanel(null)}
                />
              </div>
            ) : (
              <>
                <ListSection title="Pinned" empty="Pin entries you keep coming back to.">
                  {pinned.map((id) => {
                    const e = byId(id);
                    return e ? (
                      <EntryRow
                        key={id}
                        entry={e}
                        template={tpl(e.type)}
                        onClick={() => open(id)}
                      />
                    ) : null;
                  })}
                </ListSection>
                {area === 'manuscript' && (
                  <ListSection
                    title="In this scene"
                    empty="Characters, places and other entries named in this scene appear here."
                  >
                    {sceneIds.map((id) => {
                      const e = byId(id);
                      return e ? (
                        <EntryRow
                          key={id}
                          entry={e}
                          template={tpl(e.type)}
                          onClick={() => open(id)}
                          showSummary
                        />
                      ) : null;
                    })}
                  </ListSection>
                )}
                <p className="px-4 pt-2 pb-6 text-xs text-muted">
                  Tip: type @ while writing to link an entry, or select a name to create one.
                </p>
              </>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

function ListSection({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: React.ReactNode[];
}) {
  const items = children.filter(Boolean);
  return (
    <section className="px-2 pt-3">
      <h3 className="px-2 pb-1 font-ui text-sm font-medium text-muted">{title}</h3>
      {items.length === 0 ? (
        <p className="px-2 pb-2 text-sm text-muted">{empty}</p>
      ) : (
        <ul>
          {items.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function EntryRow({
  entry,
  template,
  onClick,
  showSummary,
  snippet,
}: {
  entry: Entry;
  template?: EntryTemplate;
  onClick: () => void;
  showSummary?: boolean;
  snippet?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-start gap-2.5 rounded-control px-2 py-1.5 text-left hover:bg-surface"
    >
      <Portrait
        shape={template?.shape ?? 'circle'}
        name={entry.name}
        image={assetUrl(entry.image)}
        size="2rem"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{entry.name}</span>
        <span className="block truncate text-xs text-muted">
          {snippet ? (
            <Snippet text={snippet} />
          ) : showSummary && entry.summary ? (
            entry.summary
          ) : (
            template?.label
          )}
        </span>
      </span>
    </button>
  );
}

/** Search snippets mark hits with [[ ]]; show them highlighted. */
function Snippet({ text }: { text: string }) {
  const parts = text.split(/(\[\[.*?\]\])/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('[[') ? (
          <mark key={i} className="rounded-[2px] bg-accent-soft text-ink">
            {p.slice(2, -2)}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
