import { useState } from 'react';
import { ArrowLeft, MoreHorizontal, Plus, Trash2, UserPlus, X } from 'lucide-react';
import {
  FACTION_KINDS,
  MEMBER_STATUSES,
  STANCES,
  rosterOf,
  standingBetween,
  stanceTone,
  type Entry,
  type MemberStatus,
  type Stance,
} from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import { codexApi, factionApi, useCodexMutation, useEntries, useFactions } from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog, Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu';
import { Portrait } from '@/components/ui/Portrait';
import { Segmented } from '@/components/ui/Segmented';
import { EntryPicker } from '@/components/EntryPicker';
import { toastError } from '@/components/ui/Toast';
import { EntryDetail } from '@/features/codex/EntryDetail';

const TONE: Record<ReturnType<typeof stanceTone>, string> = {
  success: 'border-success/40 bg-success/15',
  warning: 'border-warning/50 bg-warning/20',
  danger: 'border-danger/40 bg-danger/15',
  accent: 'border-accent/40 bg-accent-soft',
  muted: 'border-line bg-panel text-muted',
};

const kindOf = (e: Entry) => (typeof e.fields.kind === 'string' ? e.fields.kind : '');

/** The Factions tool: groups and peoples, who belongs to them, and how they stand together. */
export function FactionTool() {
  const { factionId, openFaction, openTool } = useUi();
  const factions = useFactions();
  const [view, setView] = useState<'cards' | 'relations'>('cards');
  const [creating, setCreating] = useState<{ parentId: string | null } | null>(null);
  const list = factions.data ?? [];

  if (factionId && list.some((f) => f.id === factionId))
    return <Workspace key={factionId} id={factionId} onBack={() => openFaction(null)} />;

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-10 py-5 sm:py-8">
      <Button variant="quiet" size="sm" onClick={() => openTool(null)}>
        <ArrowLeft className="size-4" /> Tools
      </Button>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-display">Factions</h1>
        <div className="flex items-center gap-3">
          {list.length > 1 && (
            <Segmented
              label="View"
              value={view}
              onChange={setView}
              options={[
                { value: 'cards', label: 'Factions' },
                { value: 'relations', label: 'Relations' },
              ]}
            />
          )}
          <Button onClick={() => setCreating({ parentId: null })}>
            <Plus className="size-4" /> New faction
          </Button>
        </div>
      </div>
      {factions.isPending ? null : list.length === 0 ? (
        <EmptyState
          title="No factions yet"
          action={<Button onClick={() => setCreating({ parentId: null })}>Create a faction</Button>}
        >
          Noble houses, guilds, faiths, armies, nations and peoples: who belongs to them, what they
          want, and how they stand with each other.
        </EmptyState>
      ) : view === 'relations' && list.length > 1 ? (
        <RelationsMatrix factions={list} onOpen={openFaction} />
      ) : (
        <FactionCards factions={list} onOpen={openFaction} />
      )}
      <NewFactionDialog
        parentId={creating?.parentId ?? null}
        open={!!creating}
        onClose={() => setCreating(null)}
        onCreated={openFaction}
      />
    </div>
  );
}

function FactionCards({ factions, onOpen }: { factions: Entry[]; onOpen: (id: string) => void }) {
  const entries = useEntries().data ?? [];
  const nameOf = (id: unknown) =>
    typeof id === 'string' ? entries.find((e) => e.id === id)?.name : undefined;
  const top = factions.filter((f) => !factions.some((p) => p.id === f.parentId));
  const card = (f: Entry, depth: number) => {
    const roster = rosterOf(f, entries);
    const subs = factions.filter((s) => s.parentId === f.id);
    return (
      <li key={f.id} className={depth ? 'ml-6' : ''}>
        <button
          type="button"
          onClick={() => onOpen(f.id)}
          className="flex w-full items-center gap-3 rounded-card border bg-surface p-3 text-left hover:border-line-strong"
        >
          <Portrait shape="shield" name={f.name} image={assetUrl(f.image)} size="2.75rem" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-heading text-lg">{f.name}</span>
            <span className="block truncate text-sm text-muted">
              {[
                kindOf(f),
                nameOf(f.fields.leader) && `led by ${nameOf(f.fields.leader)}`,
                `${roster.length} ${roster.length === 1 ? 'member' : 'members'}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
        </button>
        {subs.length > 0 && (
          <ul className="mt-2 space-y-2">{subs.map((s) => card(s, depth + 1))}</ul>
        )}
      </li>
    );
  };
  return (
    <ul className="mt-6 grid max-w-[64rem] grid-cols-2 gap-3">{top.map((f) => card(f, 0))}</ul>
  );
}

/** Every faction against every other: how each pair stands, set from the grid. */
function RelationsMatrix({
  factions,
  onOpen,
}: {
  factions: Entry[];
  onOpen: (id: string) => void;
}) {
  const set = useCodexMutation(factionApi.setStanding);
  return (
    <div className="mt-6 overflow-auto">
      <table className="border-separate border-spacing-1 text-sm">
        <caption className="mb-2 text-left text-muted">
          Read across: how the faction on the left stands with each one above. Click a square to
          change it; the other side updates to match.
        </caption>
        <thead>
          <tr>
            <th />
            {factions.map((f) => (
              <th
                key={f.id}
                scope="col"
                className="relative h-28 w-[5.75rem] min-w-[5.75rem] font-normal"
              >
                {/* Slanted, and out of the flow, so long names never widen a column. */}
                <span
                  title={f.name}
                  className="absolute bottom-2 left-[45%] block max-w-[9rem] origin-bottom-left -rotate-45 truncate text-left whitespace-nowrap"
                >
                  {f.name}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {factions.map((a) => (
            <tr key={a.id}>
              <th scope="row" className="pr-2 text-right font-normal whitespace-nowrap">
                <button type="button" className="hover:text-accent" onClick={() => onOpen(a.id)}>
                  {a.name}
                </button>
              </th>
              {factions.map((b) => {
                if (a.id === b.id)
                  return <td key={b.id} className="h-9 w-[5.75rem] rounded-control bg-line/40" />;
                const s = standingBetween(a, b);
                return (
                  <td key={b.id} className="p-0">
                    <Menu
                      trigger={
                        <button
                          type="button"
                          aria-label={`${a.name} and ${b.name}: ${s?.stance ?? 'no standing'}`}
                          title={
                            s
                              ? `${a.name} — ${s.stance} — ${b.name}${s.note ? `\n${s.note}` : ''}`
                              : 'Set a standing'
                          }
                          className={cn(
                            'h-9 w-[5.75rem] truncate rounded-control border px-1 text-xs',
                            TONE[stanceTone(s?.stance ?? null)],
                            !s && 'border-dashed',
                          )}
                        >
                          {s?.stance ?? '·'}
                        </button>
                      }
                    >
                      {STANCES.map((st) => (
                        <MenuItem
                          key={st}
                          onSelect={() =>
                            set.mutate(
                              { id: a.id, otherId: b.id, stance: st, note: s?.note ?? '' },
                              { onError: toastError },
                            )
                          }
                        >
                          {st}
                          {s?.stance === st ? ' (current)' : ''}
                        </MenuItem>
                      ))}
                      <MenuSeparator />
                      <MenuItem
                        disabled={!s}
                        onSelect={() =>
                          set.mutate(
                            { id: a.id, otherId: b.id, stance: null },
                            { onError: toastError },
                          )
                        }
                      >
                        No standing
                      </MenuItem>
                    </Menu>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Tab = 'members' | 'relations' | 'details';

function Workspace({ id, onBack }: { id: string; onBack: () => void }) {
  const factions = useFactions().data ?? [];
  const entries = useEntries().data ?? [];
  const faction = factions.find((f) => f.id === id)!;
  const { openFaction } = useUi();
  const [tab, setTab] = useState<Tab>('members');
  const [creatingSub, setCreatingSub] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const remove = useCodexMutation(codexApi.deleteEntry);
  const parent = factions.find((f) => f.id === faction.parentId);
  const subs = factions.filter((f) => f.parentId === faction.id);
  const roster = rosterOf(faction, entries);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="border-b bg-surface px-4 sm:px-8 pt-3">
        <Button
          variant="quiet"
          size="sm"
          onClick={() => (parent ? openFaction(parent.id) : onBack())}
        >
          <ArrowLeft className="size-4" /> {parent ? parent.name : 'Factions'}
        </Button>
        <div className="mt-1 flex items-center gap-4">
          <Portrait
            shape="shield"
            name={faction.name}
            image={assetUrl(faction.image)}
            size="3rem"
          />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl sm:text-display">{faction.name}</h1>
            <div className="text-sm text-muted">
              {[
                kindOf(faction) || 'Faction',
                `${roster.length} ${roster.length === 1 ? 'member' : 'members'}`,
                subs.length ? `${subs.length} within it` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
          <Menu
            align="end"
            trigger={
              <Button variant="quiet" size="icon" aria-label="Faction options">
                <MoreHorizontal className="size-4" />
              </Button>
            }
          >
            <MenuItem icon={<Plus className="size-4" />} onSelect={() => setCreatingSub(true)}>
              New faction within this one…
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              danger
              icon={<Trash2 className="size-4" />}
              onSelect={() => setDeleting(true)}
            >
              Delete faction
            </MenuItem>
          </Menu>
        </div>
        <nav aria-label="Faction sections" className="mt-3 -mb-px flex gap-1">
          {(
            [
              ['members', 'Members'],
              ['relations', 'Relations'],
              ['details', 'Details'],
            ] as const
          ).map(([t, label]) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-current={tab === t ? 'page' : undefined}
              className={cn(
                'border-b-2 px-3 py-2',
                tab === t
                  ? 'border-accent font-medium'
                  : 'border-transparent text-muted hover:text-ink',
              )}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'members' && (
          <Members faction={faction} subs={subs} onAddSub={() => setCreatingSub(true)} />
        )}
        {tab === 'relations' && <Relations faction={faction} factions={factions} />}
        {tab === 'details' && <EntryDetail id={faction.id} />}
      </div>
      <NewFactionDialog
        parentId={faction.id}
        parentName={faction.name}
        open={creatingSub}
        onClose={() => setCreatingSub(false)}
        onCreated={openFaction}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${faction.name}?`}
        description="The faction is deleted from the codex. Its members are not affected."
        confirmLabel="Delete faction"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(faction.id, {
            onSuccess: () => {
              setDeleting(false);
              onBack();
            },
            onError: toastError,
          })
        }
      />
    </div>
  );
}

function Members({
  faction,
  subs,
  onAddSub,
}: {
  faction: Entry;
  subs: Entry[];
  onAddSub: () => void;
}) {
  const entries = useEntries().data ?? [];
  const { openEntry, openFaction } = useUi();
  const add = useCodexMutation(factionApi.addMember);
  const update = useCodexMutation(factionApi.updateMember);
  const remove = useCodexMutation(factionApi.removeMember);
  const create = useCodexMutation(codexApi.createEntry);
  const roster = rosterOf(faction, entries);
  const addMember = (entryId: string) =>
    add.mutate({ id: faction.id, entryId, status: 'Active' }, { onError: toastError });

  return (
    <div className="mx-auto max-w-[56rem] px-4 sm:px-8 py-6">
      <div className="mb-3 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
        <h2 className="font-heading text-xl">Members</h2>
        <EntryPicker
          type="character"
          exclude={roster.filter((r) => r.member).map((r) => r.entry.id)}
          onPick={(e) => addMember(e.id)}
          onCreate={(name) =>
            create.mutate(
              { type: 'character', name },
              { onSuccess: (e) => addMember(e.id), onError: toastError },
            )
          }
          trigger={
            <Button size="sm">
              <UserPlus className="size-4" /> Add member
            </Button>
          }
        />
      </div>
      {roster.length === 0 ? (
        <p className="rounded-card border border-dashed p-6 text-center text-sm text-muted">
          No members yet. Add the people who belong, with their role or rank.
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="py-1 font-normal">Name</th>
              <th className="py-1 font-normal">Role or rank</th>
              <th className="py-1 font-normal">Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {roster.map(({ entry, member }) => (
              <tr key={entry.id} className="border-t">
                <td className="py-1.5 pr-3">
                  <button
                    type="button"
                    onClick={() => openEntry(entry.id)}
                    className="flex items-center gap-2 font-medium hover:text-accent"
                  >
                    <Portrait
                      shape="circle"
                      name={entry.name}
                      image={assetUrl(entry.image)}
                      size="1.75rem"
                    />
                    {entry.name}
                  </button>
                </td>
                {member ? (
                  <>
                    <td className="py-1.5 pr-3">
                      <Input
                        aria-label={`Role of ${entry.name}`}
                        defaultValue={member.role}
                        placeholder="Member"
                        onBlur={(e) =>
                          e.target.value !== member.role &&
                          update.mutate(
                            { id: faction.id, memberId: member.id, role: e.target.value.trim() },
                            { onError: toastError },
                          )
                        }
                        className="h-8"
                      />
                    </td>
                    <td className="py-1.5 pr-3">
                      <Select
                        aria-label={`Status of ${entry.name}`}
                        value={member.status}
                        onChange={(e) =>
                          update.mutate(
                            {
                              id: faction.id,
                              memberId: member.id,
                              status: e.target.value as MemberStatus,
                            },
                            { onError: toastError },
                          )
                        }
                        className="h-8 py-0"
                      >
                        {MEMBER_STATUSES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </Select>
                    </td>
                    <td className="py-1.5 text-right">
                      <Button
                        variant="quiet"
                        size="icon-sm"
                        aria-label={`Remove ${entry.name}`}
                        onClick={() =>
                          remove.mutate(
                            { id: faction.id, memberId: member.id },
                            { onError: toastError },
                          )
                        }
                      >
                        <X className="size-3.5" />
                      </Button>
                    </td>
                  </>
                ) : (
                  <td colSpan={3} className="py-1.5 text-muted">
                    Lists {faction.name} among their affiliations.{' '}
                    <button
                      type="button"
                      className="text-accent hover:underline"
                      onClick={() => addMember(entry.id)}
                    >
                      Add a role
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="mt-8 mb-3 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
        <h2 className="font-heading text-xl">Within {faction.name}</h2>
        <Button variant="secondary" size="sm" onClick={onAddSub}>
          <Plus className="size-4" /> New faction within
        </Button>
      </div>
      {subs.length === 0 ? (
        <p className="text-sm text-muted">
          Branches, chapters, cadet houses, cells or clans that belong to this faction.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {subs.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => openFaction(s.id)}
                className="flex w-full items-center gap-2 rounded-card border bg-surface p-2.5 text-left hover:border-line-strong"
              >
                <Portrait shape="shield" name={s.name} image={assetUrl(s.image)} size="2rem" />
                <span className="truncate">{s.name}</span>
                <span className="ml-auto text-xs text-muted">{kindOf(s)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Relations({ faction, factions }: { faction: Entry; factions: Entry[] }) {
  const set = useCodexMutation(factionApi.setStanding);
  const others = factions.filter((f) => f.id !== faction.id);
  if (!others.length)
    return (
      <p className="mx-auto max-w-[48rem] px-4 sm:px-8 py-6 text-muted">
        Make another faction to say how they stand with {faction.name}.
      </p>
    );
  return (
    <div className="mx-auto max-w-[56rem] px-4 sm:px-8 py-6">
      <p className="mb-4 text-sm text-muted">
        How {faction.name} stands with each faction. Setting one here sets the other side too: if{' '}
        {faction.name} is overlord of a faction, that faction is its vassal.
      </p>
      <ul className="space-y-2">
        {others.map((o) => {
          const s = standingBetween(faction, o);
          const save = (stance: Stance | null, note = s?.note ?? '') =>
            set.mutate({ id: faction.id, otherId: o.id, stance, note }, { onError: toastError });
          return (
            <li
              key={o.id}
              className={cn(
                'grid grid-cols-[1fr_11rem_1.4fr] items-center gap-3 rounded-card border p-2.5',
                TONE[stanceTone(s?.stance ?? null)],
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <Portrait shape="shield" name={o.name} image={assetUrl(o.image)} size="1.75rem" />
                <span className="truncate font-medium">{o.name}</span>
              </span>
              <Select
                aria-label={`How ${faction.name} stands with ${o.name}`}
                value={s?.stance ?? ''}
                onChange={(e) => save((e.target.value || null) as Stance | null)}
                className="h-8 py-0"
              >
                <option value="">No standing</option>
                {STANCES.map((st) => (
                  <option key={st}>{st}</option>
                ))}
              </Select>
              <Input
                key={s?.note ?? ''}
                aria-label={`Note on ${o.name}`}
                defaultValue={s?.note ?? ''}
                placeholder={s ? 'Why: a treaty, a feud, a marriage…' : ''}
                disabled={!s}
                onBlur={(e) => s && e.target.value !== s.note && save(s.stance, e.target.value)}
                className="h-8"
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function NewFactionDialog({
  parentId,
  parentName,
  open,
  onClose,
  onCreated,
}: {
  parentId: string | null;
  parentName?: string;
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('');
  const create = useCodexMutation(factionApi.create);
  const submit = () =>
    name.trim() &&
    create.mutate(
      { name: name.trim(), kind, parentId },
      {
        onSuccess: (e) => {
          setName('');
          setKind('');
          onClose();
          onCreated(e.id);
        },
        onError: toastError,
      },
    );
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={parentName ? `New faction within ${parentName}` : 'New faction'}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || create.isPending} onClick={submit}>
            Create faction
          </Button>
        </>
      }
    >
      <FieldRow label="Name">
        {(fid) => (
          <Input
            id={fid}
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="House Vael, the Saltwrights’ Guild, the Ninth Legion…"
          />
        )}
      </FieldRow>
      <FieldRow label="Kind" className="mt-4">
        {(fid) => (
          <Select id={fid} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Choose later</option>
            {FACTION_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </Select>
        )}
      </FieldRow>
    </Dialog>
  );
}
