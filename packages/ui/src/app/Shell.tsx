import { useEffect, useState, type ReactNode } from 'react';
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  Globe2,
  Info,
  Library,
  LogOut,
  Menu as MenuIcon,
  Network,
  Map,
  Palette,
  PanelRight,
  Sparkles,
} from 'lucide-react';
import type { CurrentWorld } from '@wb/core/shared';
import { desktop, downloadFile, isRemote } from '@/lib/api';
import { useCloseWorld, useRenameWorld } from '@/lib/queries';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FieldRow, Input } from '@/components/ui/Field';
import { Menu, MenuItem, MenuSeparator, Popover } from '@/components/ui/Menu';
import { Sheet } from '@/components/ui/Sheet';
import { useLayout, useTyping } from '@/lib/layout';
import { toastError } from '@/components/ui/Toast';
import { ManuscriptView } from '@/features/manuscript/ManuscriptView';
import { CodexView } from '@/features/codex/CodexView';
import { ToolsView } from '@/features/tools/ToolsView';
import { MapsView } from '@/features/maps/MapsView';
import { SettingsView } from '@/features/settings/SettingsView';
import { ReferencePanel } from '@/features/reference/ReferencePanel';
import { AboutDialog } from '@/features/about/AboutDialog';
import { NetworkView } from '@/features/network/NetworkView';
import { useHostStatus } from '@/features/network/host';
import { useSignOut } from '@/features/session/SessionGate';
import { StatusBar, useStatus } from './StatusBar';
import { useUi, type Area } from './store';

const AREAS: { id: Area; label: string; icon: ReactNode }[] = [
  { id: 'manuscript', label: 'Manuscript', icon: <BookOpen className="size-4" /> },
  { id: 'codex', label: 'Codex', icon: <Library className="size-4" /> },
  { id: 'tools', label: 'Tools', icon: <Sparkles className="size-4" /> },
  { id: 'maps', label: 'Maps', icon: <Map className="size-4" /> },
];

export function Shell({ current }: { current: CurrentWorld }) {
  const { area, setArea, panelOpen, togglePanel, openTool, openMap, openEntry, shelf, showShelf } =
    useUi();
  const layout = useLayout();
  const typing = useTyping();
  // Which layout is showing, for styles and tests.
  const layoutAttrs = {
    'data-layout': layout.size,
    'data-short': layout.short || undefined,
    'data-fold': layout.fold
      ? `${Math.round(layout.fold.start)}-${Math.round(layout.fold.end)}`
      : undefined,
  };
  const [aboutOpen, setAboutOpen] = useState(false);
  // Clicking the section you are already in returns to its start page.
  const goTo = (id: Area) => {
    if (id === area) {
      if (id === 'tools') openTool(null);
      if (id === 'maps') openMap(null);
      if (id === 'codex') openEntry(null);
      if (id === 'manuscript') showShelf();
      return;
    }
    setArea(id);
  };
  // The reference panel serves writing; it lives beside the manuscript and the codex.
  const panelArea = (area === 'manuscript' && !shelf) || area === 'codex';
  // On phones and narrow windows it opens over the page instead, when asked for.
  const panelAsSheet = layout.size !== 'expanded' && !layout.fold;
  const showPanel = panelOpen && panelArea && !panelAsSheet;
  const [panelSheet, setPanelSheet] = useState(false);
  useEffect(
    () =>
      // Tapping a name in the text shows its entry: on small screens that opens the sheet.
      useUi.subscribe((s, prev) => {
        if (s.panelEntryId && s.panelEntryId !== prev.panelEntryId && panelAsSheet)
          setPanelSheet(true);
      }),
    [panelAsSheet],
  );
  // Leaving the manuscript or codex, or widening the window, closes it.
  const panelSheetOpen = panelSheet && panelArea && panelAsSheet;

  const views = (
    <>
      {area === 'manuscript' && <ManuscriptView />}
      {area === 'codex' && <CodexView />}
      {area === 'tools' && <ToolsView />}
      {area === 'maps' && <MapsView />}
      {area === 'settings' && <SettingsView />}
      {area === 'network' && !isRemote && <NetworkView />}
    </>
  );
  const panelButton = panelArea && panelAsSheet && (
    <Button
      variant="quiet"
      size="icon"
      aria-label="Reference"
      aria-pressed={panelSheetOpen}
      onClick={() => setPanelSheet(true)}
    >
      <PanelRight className="size-5" />
    </Button>
  );
  const panelSheetEl = panelAsSheet && (
    <Sheet
      open={panelSheetOpen}
      onOpenChange={setPanelSheet}
      title={area === 'codex' ? 'Reference' : 'Side panel'}
      side={layout.size === 'compact' ? 'bottom' : 'right'}
      hideHeader={false}
    >
      <ReferencePanel worldId={current.world.id} inSheet />
    </Sheet>
  );
  const about = <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />;

  // Phones: a bar on top, the page, and tabs along the bottom (within thumb reach).
  if (layout.size === 'compact') {
    return (
      <div className="flex h-full flex-col" {...layoutAttrs}>
        <header data-testid="app-bar" className="safe-top safe-x shrink-0 border-b bg-panel">
          <div className="flex h-[var(--wb-appbar-height)] items-center gap-1 px-1 short:h-10">
            <div className="min-w-0 flex-1">
              <WorldMenu current={current} bare />
            </div>
            <StatusChip />
            {panelButton}
          </div>
        </header>
        <main className="safe-x relative min-h-0 min-w-0 flex-1 overflow-hidden bg-bg">
          {views}
        </main>
        {/* While typing the keyboard is up: the tabs step aside for the text. */}
        {!typing && <TabBar area={area} goTo={goTo} onAbout={() => setAboutOpen(true)} />}
        {panelSheetEl}
        {about}
      </div>
    );
  }

  // Foldables opened, tablets, phones on their side: an icon rail instead of the sidebar.
  if (layout.size === 'medium') {
    return (
      <div className="flex h-full flex-col" {...layoutAttrs}>
        <div className="flex min-h-0 flex-1">
          <nav
            aria-label="Main"
            className="safe-left safe-top safe-bottom flex w-rail shrink-0 flex-col items-stretch overflow-y-auto border-r bg-panel"
          >
            <WorldMenu current={current} rail />
            <div className="flex flex-col gap-1 px-1 pt-2">
              {AREAS.map((a) => (
                <RailButton
                  key={a.id}
                  active={area === a.id}
                  onClick={() => goTo(a.id)}
                  icon={a.icon}
                >
                  {a.label}
                </RailButton>
              ))}
            </div>
            {panelArea && panelAsSheet && (
              <div className="mt-2 flex flex-col border-t px-1 pt-2">
                <RailButton
                  active={panelSheetOpen}
                  onClick={() => setPanelSheet(true)}
                  icon={<PanelRight className="size-4" />}
                >
                  Reference
                </RailButton>
              </div>
            )}
            <div className="mt-auto flex flex-col gap-1 px-1 pt-2 pb-2">
              <RailButton
                active={area === 'settings'}
                onClick={() => setArea('settings')}
                icon={<Palette className="size-4" />}
              >
                Appearance
              </RailButton>
              {isRemote ? (
                <SignOutButton rail />
              ) : (
                <RailButton
                  active={area === 'network'}
                  onClick={() => setArea('network')}
                  icon={<Network className="size-4" />}
                >
                  Network
                </RailButton>
              )}
              <RailButton
                active={false}
                onClick={() => setAboutOpen(true)}
                icon={<Info className="size-4" />}
              >
                About
              </RailButton>
            </div>
          </nav>
          <main className="relative min-w-0 flex-1 overflow-hidden bg-bg">{views}</main>
          {showPanel && <ReferencePanel worldId={current.world.id} />}
        </div>
        {!layout.short && <StatusBar />}
        {panelSheetEl}
        {about}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col" {...layoutAttrs}>
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Main" className="flex w-sidebar shrink-0 flex-col border-r bg-panel">
          <WorldMenu current={current} />
          <div className="flex flex-col gap-0.5 px-2 pt-2">
            {AREAS.map((a) => (
              <NavButton key={a.id} active={area === a.id} onClick={() => goTo(a.id)} icon={a.icon}>
                {a.label}
              </NavButton>
            ))}
          </div>
          <div className="mt-auto flex flex-col gap-0.5 px-2 pb-2">
            <NavButton
              active={area === 'settings'}
              onClick={() => setArea('settings')}
              icon={<Palette className="size-4" />}
            >
              Appearance
            </NavButton>
            {isRemote ? (
              <SignOutButton />
            ) : (
              <NavButton
                active={area === 'network'}
                onClick={() => setArea('network')}
                icon={<Network className="size-4" />}
              >
                Network
                <SharedChip />
              </NavButton>
            )}
            <NavButton
              active={false}
              onClick={() => setAboutOpen(true)}
              icon={<Info className="size-4" />}
            >
              About
            </NavButton>
            {about}
          </div>
        </nav>

        <main className="relative min-w-0 flex-1 overflow-hidden bg-bg">{views}</main>

        {showPanel && <ReferencePanel worldId={current.world.id} />}
        {panelSheetEl}
      </div>

      <StatusBar
        right={
          panelArea && (
            <button
              type="button"
              onClick={panelAsSheet ? () => setPanelSheet(true) : togglePanel}
              className="flex items-center gap-1.5 hover:text-ink"
              aria-pressed={panelOpen}
            >
              <PanelRight className="size-3.5" />
              {panelOpen ? 'Hide reference' : 'Show reference'}
            </button>
          )
        }
      />
    </div>
  );
}

/** Phones: the page's status (word counts, saved or not) behind one small button. */
function StatusChip() {
  const items = useStatus((s) => s.items);
  if (!items) return null;
  return (
    <Popover
      align="end"
      trigger={
        <Button variant="quiet" size="icon" aria-label="Status">
          <BarChart3 className="size-5" />
        </Button>
      }
    >
      <div data-testid="status-bar" className="flex flex-col items-start gap-2 text-sm text-muted">
        {items}
      </div>
    </Popover>
  );
}

/** Phones: the main areas as tabs along the bottom, the rest under More. */
function TabBar({
  area,
  goTo,
  onAbout,
}: {
  area: Area;
  goTo: (a: Area) => void;
  onAbout: () => void;
}) {
  const [more, setMore] = useState(false);
  const setArea = useUi((s) => s.setArea);
  const inMore = area === 'settings' || area === 'network';
  const item = (active: boolean, label: string, icon: ReactNode, onClick: () => void) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs transition-colors',
        active ? 'font-medium text-accent' : 'text-muted',
      )}
    >
      <span
        className={cn(
          'flex h-7 w-12 items-center justify-center rounded-full [&>svg]:size-5',
          active && 'bg-accent-soft',
        )}
      >
        {icon}
      </span>
      <span className="max-w-full truncate short:sr-only">{label}</span>
    </button>
  );
  return (
    <nav aria-label="Main" className="safe-bottom safe-x shrink-0 border-t bg-panel">
      <div className="flex h-[var(--wb-tabbar-height)] items-stretch short:h-11">
        {AREAS.map((a) => item(area === a.id, a.label, a.icon, () => goTo(a.id)))}
        {item(inMore || more, 'More', <MenuIcon />, () => setMore(true))}
      </div>
      <Sheet open={more} onOpenChange={setMore} title="More">
        <div className="flex flex-col p-2 pb-4">
          <SheetLink
            icon={<Palette className="size-5" />}
            onClick={() => {
              setMore(false);
              setArea('settings');
            }}
          >
            Appearance
          </SheetLink>
          {isRemote ? (
            <SignOutButton sheet />
          ) : (
            <SheetLink
              icon={<Network className="size-5" />}
              onClick={() => {
                setMore(false);
                setArea('network');
              }}
            >
              Network <SharedChip />
            </SheetLink>
          )}
          <SheetLink
            icon={<Info className="size-5" />}
            onClick={() => {
              setMore(false);
              onAbout();
            }}
          >
            About
          </SheetLink>
        </div>
      </Sheet>
    </nav>
  );
}

function SheetLink({
  icon,
  onClick,
  children,
}: {
  icon: ReactNode;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[var(--wb-touch-target)] items-center gap-3 rounded-control px-3 text-left text-md hover:bg-accent-soft"
    >
      <span className="text-muted">{icon}</span>
      <span className="flex flex-1 items-center gap-2">{children}</span>
    </button>
  );
}

function RailButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-h-[var(--wb-touch-target)] flex-col items-center justify-center gap-0.5 rounded-control px-0 py-1 text-xs transition-colors',
        active ? 'font-medium text-ink' : 'text-muted hover:text-ink',
      )}
    >
      <span
        className={cn(
          'flex h-7 w-11 items-center justify-center rounded-full',
          active && 'bg-accent-soft text-accent',
        )}
      >
        {icon}
      </span>
      <span className="max-w-full truncate short:sr-only">{children}</span>
    </button>
  );
}

function NavButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-8 items-center gap-2.5 rounded-control px-2.5 text-left transition-colors',
        active
          ? 'bg-surface font-medium text-ink shadow-[0_0_0_1px_var(--wb-line)]'
          : 'text-muted hover:text-ink',
      )}
    >
      <span className={active ? 'text-accent' : ''}>{icon}</span>
      {children}
    </button>
  );
}

/** Shown beside Network while other devices can use the app. */
function SharedChip() {
  const status = useHostStatus();
  if (!status.data?.running) return null;
  return (
    <span className="ml-auto rounded-control bg-accent-soft px-1.5 text-xs font-medium text-accent">
      {status.data.mode === 'internet' ? 'Internet' : 'Shared'}
    </span>
  );
}

function SignOutButton({ rail, sheet }: { rail?: boolean; sheet?: boolean }) {
  const signOut = useSignOut();
  const run = () => void signOut().catch(toastError);
  if (rail)
    return (
      <RailButton active={false} onClick={run} icon={<LogOut className="size-4" />}>
        Sign out
      </RailButton>
    );
  if (sheet)
    return (
      <SheetLink icon={<LogOut className="size-5" />} onClick={run}>
        Sign out
      </SheetLink>
    );
  return (
    <NavButton
      active={false}
      onClick={() => void signOut().catch(toastError)}
      icon={<LogOut className="size-4" />}
    >
      Sign out
    </NavButton>
  );
}

function WorldMenu({
  current,
  bare,
  rail,
}: {
  current: CurrentWorld;
  /** In the phone's top bar: no frame of its own. */
  bare?: boolean;
  /** On the icon rail: just an icon. */
  rail?: boolean;
}) {
  const close = useCloseWorld();
  const rename = useRenameWorld();
  const resetForWorld = useUi((s) => s.resetForWorld);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(current.world.name);

  return (
    <div className={bare ? '' : rail ? 'flex justify-center border-b py-2' : 'border-b px-2 py-2'}>
      <Menu
        trigger={
          rail ? (
            <button
              type="button"
              className="flex size-[var(--wb-touch-target)] items-center justify-center rounded-control text-accent hover:bg-surface"
              aria-label="World menu"
              title={current.world.name}
            >
              <Globe2 className="size-5" />
            </button>
          ) : (
            <button
              type="button"
              className={cn(
                'flex w-full items-center gap-2 rounded-control px-2 text-left hover:bg-surface',
                bare ? 'min-h-[var(--wb-touch-target)] max-w-full' : 'py-1.5',
              )}
              aria-label="World menu"
            >
              <span className="min-w-0 flex-1 truncate font-heading text-lg italic">
                {current.world.name}
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted" />
            </button>
          )
        }
      >
        <MenuItem
          onSelect={() => {
            setName(current.world.name);
            setRenaming(true);
          }}
        >
          Rename world
        </MenuItem>
        {desktop && (
          <MenuItem onSelect={() => void desktop?.reveal(current.path)}>Show folder</MenuItem>
        )}
        <MenuSeparator />
        <MenuItem
          onSelect={() => downloadFile('/export/world', 'world.worldzip').catch(toastError)}
        >
          Export world archive
        </MenuItem>
        <MenuItem onSelect={() => downloadFile('/export/codex', 'codex.zip').catch(toastError)}>
          Export codex as Markdown
        </MenuItem>
        <MenuSeparator />
        <MenuItem
          onSelect={() =>
            close.mutate(undefined, { onSuccess: resetForWorld, onError: toastError })
          }
        >
          Close world
        </MenuItem>
      </Menu>

      <Dialog
        open={renaming}
        onOpenChange={setRenaming}
        title="Rename world"
        description="Changes the name shown in the app. The folder on disk keeps its name."
        footer={
          <>
            <Button variant="quiet" onClick={() => setRenaming(false)}>
              Cancel
            </Button>
            <Button
              disabled={!name.trim()}
              onClick={() =>
                rename.mutate(name.trim(), {
                  onSuccess: () => setRenaming(false),
                  onError: toastError,
                })
              }
            >
              Rename
            </Button>
          </>
        }
      >
        <FieldRow label="Name">
          {(id) => (
            <Input
              id={id}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              onKeyDown={(e) =>
                e.key === 'Enter' &&
                name.trim() &&
                rename.mutate(name.trim(), { onSuccess: () => setRenaming(false) })
              }
            />
          )}
        </FieldRow>
      </Dialog>
    </div>
  );
}
