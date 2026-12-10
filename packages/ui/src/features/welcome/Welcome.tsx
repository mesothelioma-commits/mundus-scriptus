import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FileArchive, FolderOpen, Info, Network, X } from 'lucide-react';
import type { CurrentWorld, Genre } from '@wb/core/shared';
import { about, desktop, isRemote, uploadArchive } from '@/lib/api';
import { AboutDialog } from '@/features/about/AboutDialog';
import { NetworkView } from '@/features/network/NetworkView';
import { Dialog } from '@/components/ui/Dialog';
import { keys, useCreateWorld, useForgetWorld, useOpenWorld, useRecentWorlds } from '@/lib/queries';
import { useUi } from '@/app/store';
import { Button } from '@/components/ui/Button';
import { FieldRow, Input } from '@/components/ui/Field';
import { toast, toastError } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';

/** Shown when no world is open: start a new world or pick up an existing one. */
export function Welcome() {
  const recent = useRecentWorlds();
  const open = useOpenWorld();
  const forget = useForgetWorld();
  const resetForWorld = useUi((s) => s.resetForWorld);
  const qc = useQueryClient();
  const archiveInput = useRef<HTMLInputElement>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [networkOpen, setNetworkOpen] = useState(false);
  const [importing, setImporting] = useState(false);

  const importArchive = async (file: File) => {
    setImporting(true);
    try {
      const res = await uploadArchive<{ current: CurrentWorld }>('/worlds/import', file);
      resetForWorld();
      qc.removeQueries({
        predicate: (q) => q.queryKey[0] !== 'settings' && q.queryKey[0] !== 'world',
      });
      qc.setQueryData(keys.current, res.current);
      void qc.invalidateQueries({ queryKey: keys.recent });
      toast('Imported ' + res.current.world.name);
    } catch (e) {
      toastError(e);
    } finally {
      setImporting(false);
    }
  };

  const openPath = (path: string) =>
    open.mutate(path, {
      onSuccess: resetForWorld,
      onError: toastError,
    });

  const browse = async () => {
    const path = await desktop?.pickFolder({ title: 'Open a world folder' });
    if (path) openPath(path);
  };

  const worlds = recent.data?.recent ?? [];

  return (
    <div className="min-h-full overflow-auto bg-bg">
      <div className="mx-auto grid max-w-[64rem] gap-16 px-6 py-12 md:grid-cols-[1fr_22rem] md:px-10 md:py-20">
        <section>
          <h1 className="text-hero tracking-tight" style={{ fontVariationSettings: '"opsz" 72' }}>
            Begin a world
          </h1>
          <p className="mt-3 max-w-[30rem] text-md text-muted">
            A world holds your manuscript and everything in it: characters, places, magic and maps.
            It can hold a single book or a whole series.
          </p>
          <CreateWorldForm genres={recent.data?.genres ?? []} worldsDir={recent.data?.worldsDir} />
        </section>

        <aside className="pt-4">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
            <h2 className="text-lg">Recent worlds</h2>
            {desktop && (
              <Button variant="quiet" size="sm" onClick={browse}>
                <FolderOpen className="size-4" />
                Open folder
              </Button>
            )}
          </div>
          {worlds.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Worlds you open will be listed here.</p>
          ) : (
            <ul className="mt-3 divide-y border-y">
              {worlds.map((w) => (
                <li key={w.path} className="group flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openPath(w.path)}
                    className="min-w-0 flex-1 py-3 text-left"
                    disabled={open.isPending}
                  >
                    <div className="truncate font-heading text-md group-hover:text-accent">
                      {w.name}
                    </div>
                    {/* Other devices get an id here, not the folder. */}
                    {!isRemote && (
                      <div className="truncate text-xs text-muted" title={w.path}>
                        {w.path}
                      </div>
                    )}
                  </button>
                  <Button
                    variant="quiet"
                    size="icon-sm"
                    aria-label={`Remove ${w.name} from recent worlds`}
                    title="Remove from list (keeps the files)"
                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    onClick={() => forget.mutate(w.path)}
                  >
                    <X className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button
            variant="quiet"
            size="sm"
            className="mt-4"
            disabled={importing}
            onClick={() => archiveInput.current?.click()}
          >
            <FileArchive className="size-4" /> {importing ? 'Importing…' : 'Import a world archive'}
          </Button>
          <input
            ref={archiveInput}
            type="file"
            accept=".worldzip,.zip,application/zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importArchive(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            className="mt-10 flex items-center gap-1.5 text-xs text-muted hover:text-ink"
          >
            <Info className="size-3.5" />
            About Mundus Scriptus{about ? ` ${about.version}` : ''}
          </button>
          <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
          {!isRemote && (
            <>
              <button
                type="button"
                onClick={() => setNetworkOpen(true)}
                className="mt-2 flex items-center gap-1.5 text-xs text-muted hover:text-ink"
              >
                <Network className="size-3.5" />
                Network sharing
              </button>
              <Dialog
                open={networkOpen}
                onOpenChange={setNetworkOpen}
                title="Network sharing"
                width="w-[52rem]"
              >
                <div className="-mx-6 -my-4 h-[70vh]">
                  <NetworkView />
                </div>
              </Dialog>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function CreateWorldForm({
  genres,
  worldsDir,
}: {
  genres: { id: Genre; label: string; description: string }[];
  worldsDir?: string;
}) {
  const [name, setName] = useState('');
  const [genre, setGenre] = useState<Genre>('fantasy');
  const [parentDir, setParentDir] = useState<string | null>(null);
  const create = useCreateWorld();
  const resetForWorld = useUi((s) => s.resetForWorld);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate(
      { name: name.trim(), genre, parentDir: parentDir ?? undefined },
      { onSuccess: resetForWorld, onError: toastError },
    );
  };

  const chooseFolder = async () => {
    const dir = await desktop?.pickFolder({ title: 'Where should this world be saved?' });
    if (dir) setParentDir(dir);
  };

  return (
    <form onSubmit={submit} className="mt-10 max-w-[34rem] space-y-6">
      <FieldRow label="World name">
        {(id) => (
          <Input
            id={id}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Hollowmere"
            autoFocus
            required
            maxLength={200}
          />
        )}
      </FieldRow>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Kind of story</legend>
        <p className="mb-3 text-xs text-muted">
          Sets the starting entry types. You can change them any time.
        </p>
        <div className="grid grid-cols-2 gap-3">
          {genres.map((g) => (
            <label
              key={g.id}
              className={cn(
                'cursor-pointer rounded-card border p-3 transition-colors',
                genre === g.id
                  ? 'border-accent bg-accent-soft'
                  : 'bg-surface hover:border-line-strong',
              )}
            >
              <input
                type="radio"
                name="genre"
                value={g.id}
                checked={genre === g.id}
                onChange={() => setGenre(g.id)}
                className="sr-only"
              />
              <div className="font-medium">{g.label}</div>
              <div className="mt-0.5 text-sm text-muted">{g.description}</div>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex items-center gap-4">
        <Button type="submit" disabled={!name.trim() || create.isPending}>
          {create.isPending ? 'Creating…' : 'Create world'}
        </Button>
        <span className="min-w-0 truncate text-xs text-muted" title={parentDir ?? worldsDir}>
          {isRemote
            ? 'Saved on the computer sharing Mundus Scriptus'
            : `Saved in ${parentDir ?? worldsDir ?? 'your Documents folder'}`}
        </span>
        {desktop && (
          <Button variant="quiet" size="sm" onClick={chooseFolder}>
            Change
          </Button>
        )}
      </div>
    </form>
  );
}
