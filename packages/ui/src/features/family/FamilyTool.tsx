import { useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink, Plus, X } from 'lucide-react';
import {
  FAMILY_TYPES,
  FamilyGraph,
  PARENT_KINDS,
  PARTNER_KINDS,
  type Entry,
  type ParentKind,
  type PartnerKind,
} from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import { familyApi, useCodexMutation, useEntries } from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FieldRow, Select } from '@/components/ui/Field';
import { Portrait } from '@/components/ui/Portrait';
import { EntryList, EntryPicker } from '@/components/EntryPicker';
import { toastError } from '@/components/ui/Toast';
import { FamilyTree } from './FamilyTree';
import { ListPane, SidePane } from '@/components/ui/SidePane';

type Relation = 'parent' | 'child' | 'partner' | 'sibling';

/** The Family trees tool: parents, partners and children, drawn as each family's tree. */
export function FamilyTool() {
  const { familyPersonId, openFamily, openTool } = useUi();
  const entries = useEntries();
  const all = useMemo(() => entries.data ?? [], [entries.data]);
  const graph = useMemo(() => new FamilyGraph(all), [all]);
  const groups = useMemo(() => graph.groups(), [graph]);
  const selected = familyPersonId && graph.byId.has(familyPersonId) ? familyPersonId : null;
  // The family shown: the selected person's, or the largest.
  const people = useMemo(
    () => (selected ? graph.familyOf(selected) : (groups[0]?.people ?? [])),
    [graph, groups, selected],
  );
  const current = groups.find((g) => g.people.includes(people[0] ?? '')) ?? null;

  const header = (
    <div className="flex flex-wrap items-center gap-3 border-b bg-surface px-6 py-2 max-sm:gap-x-2 max-sm:px-3">
      <Button variant="quiet" size="sm" onClick={() => openTool(null)}>
        <ArrowLeft className="size-4" /> Tools
      </Button>
      <h1 className="font-heading text-xl">Family trees</h1>
      <span className="ml-auto" />
      <EntryPicker
        type="character"
        exclude={groups.flatMap((g) => g.people)}
        onPick={(e) => openFamily(e.id)}
        trigger={
          <Button size="sm">
            <Plus className="size-4" /> Start a tree
          </Button>
        }
      />
    </div>
  );

  if (entries.isPending) return <div className="h-full" aria-busy="true" />;

  if (!people.length)
    return (
      <div className="flex h-full flex-col">
        {header}
        <EmptyState
          title="No families yet"
          action={
            <EntryPicker
              type="character"
              onPick={(e) => openFamily(e.id)}
              trigger={<Button>Choose someone to start with</Button>}
            />
          }
        >
          Pick a character, then add their parents, partners, children and siblings. Each family is
          drawn as a tree, generation by generation.
        </EmptyState>
      </div>
    );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {header}
      <div className="flex min-h-0 flex-1 max-lg:flex-col">
        <ListPane
          as="nav"
          ariaLabel="Families"
          label="Families"
          className="w-56 shrink-0 overflow-y-auto border-r bg-panel p-2"
        >
          <ul className="space-y-1">
            {groups.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => openFamily(g.people.includes(selected ?? '') ? selected : g.id)}
                  aria-current={g === current ? 'true' : undefined}
                  className={cn(
                    'w-full rounded-control px-2.5 py-1.5 text-left text-sm',
                    g === current
                      ? 'bg-surface font-medium shadow-pop'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  <span className="block truncate">{g.name}</span>
                  <span className="text-xs text-muted">{g.people.length} people</span>
                </button>
              </li>
            ))}
            {selected && !current && (
              <li className="rounded-control bg-surface px-2.5 py-1.5 text-sm font-medium shadow-pop">
                {graph.byId.get(selected)?.name}
                <span className="block text-xs font-normal text-muted">New tree</span>
              </li>
            )}
          </ul>
        </ListPane>
        <div className="min-w-0 flex-1">
          <FamilyTree graph={graph} people={people} selected={selected} onSelect={openFamily} />
        </div>
        {selected && (
          <PersonPanel
            key={selected}
            person={graph.byId.get(selected)!}
            graph={graph}
            onClose={() => openFamily(null)}
          />
        )}
      </div>
    </div>
  );
}

function PersonPanel({
  person,
  graph,
  onClose,
}: {
  person: Entry;
  graph: FamilyGraph;
  onClose: () => void;
}) {
  const { openEntry, openFamily } = useUi();
  const [adding, setAdding] = useState<Relation | null>(null);
  const setParent = useCodexMutation(familyApi.setParent);
  const removeParent = useCodexMutation(familyApi.removeParent);
  const setPartners = useCodexMutation(familyApi.setPartners);
  const removePartners = useCodexMutation(familyApi.removePartners);
  const parents = graph.parentsOf(person.id);
  const partners = graph.partnersOf(person.id);
  const children = graph.childrenOf(person.id);
  const siblings = graph.siblingsOf(person.id);
  const name = (id: string) => graph.byId.get(id)?.name ?? 'Unknown';

  const onError = { onError: toastError };

  return (
    <SidePane
      open
      onOpenChange={(o) => !o && onClose()}
      ownHeader
      title={person.name}
      ariaLabel={person.name}
      className="flex w-[21rem] shrink-0 flex-col border-l bg-panel"
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <Portrait shape="circle" name={person.name} image={assetUrl(person.image)} size="3rem" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-heading text-lg">{person.name}</h2>
          <button
            type="button"
            onClick={() => openEntry(person.id)}
            className="flex items-center gap-1 text-xs text-accent hover:underline"
          >
            Open in codex <ExternalLink className="size-3" />
          </button>
        </div>
        <Button variant="quiet" size="icon-sm" aria-label="Close" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <RelativeGroup title="Parents" empty={!parents.length} onAdd={() => setAdding('parent')}>
          {parents.map((p) => (
            <RelativeRow
              graph={graph}
              onOpen={openFamily}
              key={p.entryId}
              id={p.entryId}
              control={
                <Select
                  aria-label={`How ${name(p.entryId)} is a parent`}
                  value={p.kind}
                  onChange={(e) =>
                    setParent.mutate(
                      { id: person.id, parentId: p.entryId, kind: e.target.value as ParentKind },
                      onError,
                    )
                  }
                  className="h-7 w-[7.5rem] py-0 text-xs"
                >
                  {PARENT_KINDS.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </Select>
              }
              onRemove={() => removeParent.mutate({ id: person.id, parentId: p.entryId }, onError)}
            />
          ))}
        </RelativeGroup>
        <RelativeGroup title="Partners" empty={!partners.length} onAdd={() => setAdding('partner')}>
          {partners.map((p) => (
            <RelativeRow
              graph={graph}
              onOpen={openFamily}
              key={p.entryId}
              id={p.entryId}
              control={
                <Select
                  aria-label={`${person.name} and ${name(p.entryId)}`}
                  value={p.kind}
                  onChange={(e) =>
                    setPartners.mutate(
                      {
                        id: person.id,
                        partnerId: p.entryId,
                        kind: e.target.value as PartnerKind,
                        note: p.note,
                      },
                      onError,
                    )
                  }
                  className="h-7 w-[7.5rem] py-0 text-xs"
                >
                  {PARTNER_KINDS.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </Select>
              }
              onRemove={() =>
                removePartners.mutate({ id: person.id, partnerId: p.entryId }, onError)
              }
            />
          ))}
        </RelativeGroup>
        <RelativeGroup title="Children" empty={!children.length} onAdd={() => setAdding('child')}>
          {children.map((c) => {
            const other = graph
              .parentsOf(c.entryId)
              .filter((p) => p.entryId !== person.id)
              .map((p) => name(p.entryId));
            return (
              <RelativeRow
                graph={graph}
                onOpen={openFamily}
                key={c.entryId}
                id={c.entryId}
                detail={[
                  c.kind !== 'Birth' ? c.kind : null,
                  other.length ? `with ${other.join(' and ')}` : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
                onRemove={() =>
                  removeParent.mutate({ id: c.entryId, parentId: person.id }, onError)
                }
              />
            );
          })}
        </RelativeGroup>
        <RelativeGroup
          title="Siblings"
          empty={!siblings.length}
          onAdd={() => setAdding('sibling')}
          addBlocked={!parents.length}
        >
          {siblings.map((s) => (
            <RelativeRow
              graph={graph}
              onOpen={openFamily}
              key={s.entryId}
              id={s.entryId}
              detail={s.half ? 'Half-sibling' : undefined}
            />
          ))}
        </RelativeGroup>
      </div>
      {adding && (
        <AddRelativeDialog
          person={person}
          relation={adding}
          partners={partners.map((p) => p.entryId)}
          graph={graph}
          onClose={() => setAdding(null)}
        />
      )}
    </SidePane>
  );
}

function RelativeRow({
  id,
  graph,
  onOpen,
  detail,
  control,
  onRemove,
}: {
  id: string;
  graph: FamilyGraph;
  onOpen: (id: string) => void;
  detail?: string;
  control?: React.ReactNode;
  onRemove?: () => void;
}) {
  const e = graph.byId.get(id);
  const name = e?.name ?? 'Unknown';
  return (
    <li className="flex items-center gap-2 py-1">
      <button
        type="button"
        onClick={() => onOpen(id)}
        className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-accent"
      >
        <Portrait shape="circle" name={name} image={assetUrl(e?.image)} size="1.75rem" />
        <span className="min-w-0">
          <span className="block truncate text-sm">{name}</span>
          {detail && <span className="block truncate text-xs text-muted">{detail}</span>}
        </span>
      </button>
      {control}
      {onRemove && (
        <Button variant="quiet" size="icon-sm" aria-label={`Unlink ${name}`} onClick={onRemove}>
          <X className="size-3.5" />
        </Button>
      )}
    </li>
  );
}

function RelativeGroup({
  title,
  empty,
  onAdd,
  addBlocked,
  children,
}: {
  title: string;
  empty: boolean;
  onAdd: () => void;
  /** Siblings need a parent to share. */
  addBlocked?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t px-4 py-3">
      <div className="mb-1 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
        <h3 className="text-xs font-medium tracking-wide text-muted uppercase">{title}</h3>
        <Button
          variant="quiet"
          size="sm"
          aria-label={`Add ${title.toLowerCase().replace(/s$/, '')}`}
          disabled={addBlocked}
          title={addBlocked ? 'Add a parent first: siblings share parents' : undefined}
          onClick={onAdd}
        >
          <Plus className="size-3.5" /> Add
        </Button>
      </div>
      {empty ? <p className="text-xs text-muted">None recorded.</p> : <ul>{children}</ul>}
    </section>
  );
}

const TITLES: Record<Relation, string> = {
  parent: 'Add a parent',
  partner: 'Add a partner',
  child: 'Add a child',
  sibling: 'Add a sibling',
};

function AddRelativeDialog({
  person,
  relation,
  partners,
  graph,
  onClose,
}: {
  person: Entry;
  relation: Relation;
  partners: string[];
  graph: FamilyGraph;
  onClose: () => void;
}) {
  const add = useCodexMutation(familyApi.addRelative);
  const [withPartner, setWithPartner] = useState<string>(partners.length === 1 ? partners[0]! : '');
  const [kind, setKind] = useState<string>(relation === 'partner' ? 'Married' : 'Birth');
  const name = (id: string) => graph.byId.get(id)?.name ?? 'Unknown';
  const exclude = [
    person.id,
    ...graph.parentsOf(person.id).map((p) => p.entryId),
    ...graph.partnersOf(person.id).map((p) => p.entryId),
    ...graph.childrenOf(person.id).map((c) => c.entryId),
  ];
  const submit = (who: { entryId?: string; name?: string }) =>
    add.mutate(
      {
        id: person.id,
        relation,
        ...who,
        withPartnerId: relation === 'child' ? withPartner || null : null,
        kind: relation === 'sibling' ? undefined : kind,
      },
      { onSuccess: onClose, onError: toastError },
    );

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${TITLES[relation]} for ${person.name}`}
      description={
        relation === 'sibling'
          ? `They’ll share ${person.name}’s parents.`
          : 'Choose someone from the codex, or type a name to add a new character.'
      }
    >
      {relation === 'child' && partners.length > 0 && (
        <FieldRow label="Other parent" className="mb-4">
          {(id) => (
            <Select id={id} value={withPartner} onChange={(e) => setWithPartner(e.target.value)}>
              <option value="">None, or not known</option>
              {partners.map((p) => (
                <option key={p} value={p}>
                  {name(p)}
                </option>
              ))}
            </Select>
          )}
        </FieldRow>
      )}
      {relation !== 'sibling' && (
        <FieldRow label={relation === 'partner' ? 'Partnership' : 'Relationship'} className="mb-4">
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value)}>
              {(relation === 'partner' ? PARTNER_KINDS : PARENT_KINDS).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Select>
          )}
        </FieldRow>
      )}
      <EntryPickerInline
        exclude={exclude}
        onPick={(e) => submit({ entryId: e.id })}
        onCreate={(n) => submit({ name: n })}
      />
    </Dialog>
  );
}

/** The codex search list, shown in place rather than in a popover. */
function EntryPickerInline(props: {
  exclude: string[];
  onPick: (e: Entry) => void;
  onCreate: (name: string) => void;
}) {
  return (
    <div className="rounded-card border bg-surface p-1">
      <FamilyEntryList {...props} />
    </div>
  );
}

function FamilyEntryList(props: {
  exclude: string[];
  onPick: (e: Entry) => void;
  onCreate: (name: string) => void;
}) {
  const entries = useEntries().data ?? [];
  // Only people (and the like) belong in a family.
  const others = entries.filter((e) => !FAMILY_TYPES.includes(e.type)).map((e) => e.id);
  return (
    <EntryList
      exclude={[...props.exclude, ...others]}
      onPick={props.onPick}
      onCreate={props.onCreate}
    />
  );
}
