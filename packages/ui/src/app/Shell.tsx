import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  ChevronDown,
  Info,
  Library,
  LogOut,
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
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu';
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
import { StatusBar } from './StatusBar';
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
  const showPanel = panelOpen && ((area === 'manuscript' && !shelf) || area === 'codex');

  return (
    <div className="flex h-full flex-col">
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
            <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
          </div>
        </nav>

        <main className="relative min-w-0 flex-1 overflow-hidden bg-bg">
          {area === 'manuscript' && <ManuscriptView />}
          {area === 'codex' && <CodexView />}
          {area === 'tools' && <ToolsView />}
          {area === 'maps' && <MapsView />}
          {area === 'settings' && <SettingsView />}
          {area === 'network' && !isRemote && <NetworkView />}
        </main>

        {showPanel && <ReferencePanel worldId={current.world.id} />}
      </div>

      <StatusBar
        right={
          ((area === 'manuscript' && !shelf) || area === 'codex') && (
            <button
              type="button"
              onClick={togglePanel}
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

function SignOutButton() {
  const signOut = useSignOut();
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

function WorldMenu({ current }: { current: CurrentWorld }) {
  const close = useCloseWorld();
  const rename = useRenameWorld();
  const resetForWorld = useUi((s) => s.resetForWorld);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(current.world.name);

  return (
    <div className="border-b px-2 py-2">
      <Menu
        trigger={
          <button
            type="button"
            className="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left hover:bg-surface"
            aria-label="World menu"
          >
            <span className="min-w-0 flex-1 truncate font-heading text-lg italic">
              {current.world.name}
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted" />
          </button>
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
