import { useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, Plus, Trash2, X } from 'lucide-react';
import {
  DISTRICT,
  DISTRICT_KINDS,
  ESTABLISHMENT,
  ESTABLISHMENT_KINDS,
  GOVERNMENT,
  TRADE_GOOD,
  TRADE_ROUTE,
  WEALTH,
  formatPrice,
  groupsOf,
  localFactor,
  populationOf,
  priceOf,
  servicesFor,
  servicesOf,
  settlementIssues,
  sizeCategory,
  typicalBusinesses,
  type Entry,
  type Genre,
  type PopulationGroup,
  type SettlementDetail,
} from '@wb/core/shared';
import { assetUrl } from '@/lib/api';
import {
  codexApi,
  useCodexMutation,
  useEntries,
  useSettlement,
  useSettlements,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { Portrait } from '@/components/ui/Portrait';
import { toastError } from '@/components/ui/Toast';
import { EntryDetail } from '@/features/codex/EntryDetail';
import { useEntryDraft } from '@/features/codex/useEntryDraft';
import { SidePane } from '@/components/ui/SidePane';

export function SettlementTool() {
  const { settlementId, openSettlement, openTool } = useUi();
  const list = useSettlements();
  const [creating, setCreating] = useState(false);

  if (settlementId && list.data?.settlements.some((s) => s.id === settlementId)) {
    return (
      <Workspace
        key={settlementId}
        id={settlementId}
        genre={list.data.genre}
        onBack={() => openSettlement(null)}
      />
    );
  }

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-10 py-5 sm:py-8">
      <Button variant="quiet" size="sm" onClick={() => openTool(null)}>
        <ArrowLeft className="size-4" /> Tools
      </Button>
      <div className="mt-2 flex items-center justify-between gap-4 max-sm:flex-wrap max-sm:gap-y-2">
        <h1 className="text-2xl sm:text-display">Settlements</h1>
        <Button onClick={() => setCreating(true)} disabled={!list.data?.settlementType}>
          <Plus className="size-4" /> New settlement
        </Button>
      </div>
      {list.isPending ? null : list.data?.settlements.length === 0 ? (
        <EmptyState
          title="No settlements yet"
          action={<Button onClick={() => setCreating(true)}>Build a settlement</Button>}
        >
          Villages, towns, cities and stations: who lives there, which districts they live in, and
          what you can find on the street.
        </EmptyState>
      ) : (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-4">
          {list.data?.settlements.map((s) => {
            const pop = populationOf(s);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => openSettlement(s.id)}
                  className="flex h-full w-full flex-col overflow-hidden rounded-card border bg-surface text-left transition-colors hover:border-line-strong"
                >
                  {s.image && (
                    <img
                      src={assetUrl(s.image) ?? ''}
                      alt=""
                      className="aspect-[16/9] w-full object-cover"
                    />
                  )}
                  <div className="p-4">
                    <div className="font-heading text-xl">{s.name}</div>
                    <div className="text-sm text-muted">
                      {pop === null
                        ? 'Population unknown'
                        : `${sizeCategory(pop)} of ${pop.toLocaleString()}`}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <NewSettlementDialog
        open={creating}
        onOpenChange={setCreating}
        type={list.data?.settlementType ?? null}
        onCreated={openSettlement}
      />
    </div>
  );
}

const PRESETS: [string, number][] = [
  ['Hamlet', 60],
  ['Village', 450],
  ['Town', 3500],
  ['City', 18000],
  ['Large city', 60000],
];

function NewSettlementDialog({
  open,
  onOpenChange,
  type,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  type: string | null;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [population, setPopulation] = useState(3500);
  const create = useCodexMutation(codexApi.createEntry);
  const submit = () =>
    type &&
    create.mutate(
      { type, name: name.trim(), fields: { population, services: [], groups: [] } },
      {
        onSuccess: (e) => {
          onOpenChange(false);
          setName('');
          onCreated(e.id);
        },
        onError: toastError,
      },
    );
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="New settlement"
      width="w-[30rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || create.isPending} onClick={submit}>
            Create settlement
          </Button>
        </>
      }
    >
      <FieldRow label="Name">
        {(id) => (
          <Input
            id={id}
            autoFocus
            value={name}
            placeholder="Caer Linnet"
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </FieldRow>
      <fieldset className="mt-4">
        <legend className="mb-2 text-sm font-medium">Roughly how big?</legend>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map(([label, n]) => (
            <button
              key={label}
              type="button"
              aria-pressed={population === n}
              onClick={() => setPopulation(n)}
              className={cn(
                'rounded-control border px-3 py-1.5 text-sm',
                population === n ? 'border-accent bg-accent-soft' : 'hover:border-line-strong',
              )}
            >
              {label} <span className="text-muted">({n.toLocaleString()})</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">You can set the exact population afterwards.</p>
      </fieldset>
    </Dialog>
  );
}

type Tab = 'overview' | 'people' | 'districts' | 'services' | 'trade' | 'details' | 'check';

function Workspace({ id, genre, onBack }: { id: string; genre: Genre; onBack: () => void }) {
  const detail = useSettlement(id);
  const [tab, setTab] = useState<Tab>('overview');
  const [selected, setSelected] = useState<string | null>(null);
  if (detail.isPending) return <div aria-busy="true" className="h-full" />;
  if (detail.isError) return <div className="p-8 text-danger">{detail.error.message}</div>;
  const data = detail.data;
  const issues = settlementIssues(data.settlement, data.districts, genre);
  const pop = populationOf(data.settlement);
  const TABS: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'people', label: 'People' },
    { id: 'districts', label: 'Districts and places' },
    { id: 'services', label: 'Services' },
    { id: 'trade', label: 'Trade' },
    { id: 'details', label: 'Full entry' },
    { id: 'check', label: 'Consistency check' },
  ];

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b bg-surface px-4 sm:px-8 pt-3">
          <Button variant="quiet" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4" /> Settlements
          </Button>
          <h1 className="mt-1 text-2xl sm:text-display">{data.settlement.name}</h1>
          <div className="text-sm text-muted">
            {pop === null
              ? 'Population unknown'
              : `${sizeCategory(pop)} of ${pop.toLocaleString()} people`}
            , {data.districts.length} districts, {data.establishments.length} establishments
          </div>
          <nav aria-label="Settlement sections" className="mt-3 -mb-px flex gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-1.5 border-b-2 px-3 py-2 whitespace-nowrap',
                  tab === t.id
                    ? 'border-accent font-medium'
                    : 'border-transparent text-muted hover:text-ink',
                )}
              >
                {t.label}
                {t.id === 'check' && issues.length > 0 && (
                  <span className="rounded-full bg-warning px-1.5 text-xs text-on-accent tabular-nums">
                    {issues.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {tab === 'overview' && <Overview key={`o-${data.settlement.updatedAt}`} data={data} />}
          {tab === 'people' && <People key={`p-${data.settlement.updatedAt}`} data={data} />}
          {tab === 'districts' && (
            <Districts data={data} selected={selected} onSelect={setSelected} />
          )}
          {tab === 'services' && (
            <Services
              key={`s-${data.settlement.updatedAt}`}
              settlement={data.settlement}
              genre={genre}
            />
          )}
          {tab === 'trade' && <Trade data={data} />}
          {tab === 'details' && <EntryDetail id={data.settlement.id} />}
          {tab === 'check' && (
            <div className="mx-auto max-w-[48rem] px-4 sm:px-8 py-6">
              <p className="mb-4 text-muted">
                Things readers or players might notice are missing. Ignore any that don’t fit your
                world.
              </p>
              {issues.length === 0 ? (
                <p className="rounded-card border border-success p-4">Nothing missing.</p>
              ) : (
                <ul className="space-y-2">
                  {issues.map((i) => (
                    <li
                      key={i.id}
                      className="flex items-center gap-3 rounded-card border bg-surface p-3"
                    >
                      <AlertTriangle
                        className="size-4 shrink-0 text-warning"
                        aria-label="Warning"
                      />
                      {i.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
      {selected && (
        <SidePane
          open
          onOpenChange={(o) => !o && setSelected(null)}
          ownHeader
          title="Selected place"
          ariaLabel="Selected place"
          className="flex w-[26rem] shrink-0 flex-col border-l bg-panel"
        >
          <div className="flex justify-end border-b px-2 py-1.5">
            <Button
              variant="quiet"
              size="icon-sm"
              aria-label="Close"
              onClick={() => setSelected(null)}
            >
              <X className="size-4" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <EntryDetail key={selected} id={selected} compact onDeleted={() => setSelected(null)} />
          </div>
        </SidePane>
      )}
    </div>
  );
}

/** Everything inside the settlement (and the settlement itself): for residents, trade, rulers. */
const placeIds = (d: SettlementDetail) =>
  new Set([d.settlement.id, ...d.districts.map((x) => x.id), ...d.establishments.map((x) => x.id)]);

function Overview({ data }: { data: SettlementDetail }) {
  const { draft, setField } = useEntryDraft(data.settlement);
  const entries = useEntries();
  const { openGovernment, openEntry } = useUi();
  const all = entries.data ?? [];
  const pop = populationOf(draft);
  const ids = placeIds(data);
  const rulers = all.filter(
    (g) =>
      g.type === GOVERNMENT &&
      ((Array.isArray(g.fields.rulesOver) && g.fields.rulesOver.includes(data.settlement.id)) ||
        g.fields.capital === data.settlement.id),
  );
  const residents = all.filter(
    (e) => e.type === 'character' && typeof e.fields.home === 'string' && ids.has(e.fields.home),
  );
  const produced = all.filter(
    (g) =>
      g.type === TRADE_GOOD &&
      Array.isArray(g.fields.producedAt) &&
      g.fields.producedAt.some((p) => ids.has(String(p))),
  );

  return (
    <div className="mx-auto max-w-[52rem] space-y-8 px-4 sm:px-8 py-6">
      <section className="grid grid-cols-3 gap-4">
        <FieldRow
          label="Population"
          help={pop === null ? undefined : `A ${sizeCategory(pop)?.toLowerCase()}.`}
        >
          {(id) => (
            <Input
              id={id}
              type="number"
              min={0}
              defaultValue={pop ?? ''}
              onChange={(e) =>
                setField(
                  'population',
                  e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))),
                )
              }
            />
          )}
        </FieldRow>
        <FieldRow label="Wealth">
          {(id) => (
            <Select
              id={id}
              value={typeof draft.fields.wealth === 'string' ? draft.fields.wealth : ''}
              onChange={(e) => setField('wealth', e.target.value || null)}
            >
              <option value="">Not set</option>
              {WEALTH.map((w) => (
                <option key={w}>{w}</option>
              ))}
            </Select>
          )}
        </FieldRow>
        <FieldRow label="Districts">
          {() => <p className="pt-2">{data.districts.length}</p>}
        </FieldRow>
      </section>

      <section className="grid grid-cols-2 gap-6">
        <Summary
          title="Ruled by"
          empty="No government rules it yet. Set “Rules over” on a government."
        >
          {rulers.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => openGovernment(g.id)}
              className="block hover:text-accent"
            >
              {g.name}
              {g.fields.capital === data.settlement.id && (
                <span className="text-muted"> (seat of power)</span>
              )}
            </button>
          ))}
        </Summary>
        <Summary title="Produces" empty="No trade goods are produced here yet.">
          {produced.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => openEntry(g.id)}
              className="block hover:text-accent"
            >
              {g.name}
            </button>
          ))}
        </Summary>
        <Summary
          title={`Residents (${residents.length})`}
          empty="Characters whose home is here, or anywhere inside, appear here."
        >
          {residents.slice(0, 8).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => openEntry(r.id)}
              className="flex items-center gap-2 hover:text-accent"
            >
              <Portrait shape="circle" name={r.name} image={assetUrl(r.image)} size="1.5rem" />
              {r.name}
            </button>
          ))}
        </Summary>
        <Summary title="Services" empty="None recorded. See Services.">
          {servicesOf(draft).length > 0 && <p>{servicesOf(draft).join(', ')}</p>}
        </Summary>
      </section>
    </div>
  );
}

function Summary({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: React.ReactNode;
}) {
  const has = Array.isArray(children) ? children.length > 0 : !!children;
  return (
    <div className="rounded-card border bg-surface p-4">
      <h2 className="mb-2 text-lg">{title}</h2>
      {has ? (
        <div className="space-y-1">{children}</div>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </div>
  );
}

function People({ data }: { data: SettlementDetail }) {
  const { draft, setField } = useEntryDraft(data.settlement);
  const groups = groupsOf(draft);
  const pop = populationOf(draft);
  const total = groups.reduce((n, g) => n + g.share, 0);
  const save = (next: PopulationGroup[]) => setField('groups', next);
  const change = (gid: string, patch: Partial<PopulationGroup>) =>
    save(groups.map((g) => (g.id === gid ? { ...g, ...patch } : g)));
  return (
    <div className="mx-auto max-w-[44rem] px-4 sm:px-8 py-6">
      <h2 className="text-xl">Who lives here</h2>
      <p className="mb-4 text-sm text-muted">
        Peoples, species, classes or castes, by share of the population.
      </p>
      <ul className="space-y-2">
        {groups.map((g) => (
          <li key={g.id} className="rounded-card border bg-surface p-3">
            <div className="flex items-center gap-2">
              <Input
                aria-label="Group"
                value={g.name}
                onChange={(e) => change(g.id, { name: e.target.value })}
                className="h-8 flex-1"
              />
              <Input
                aria-label={`${g.name} share`}
                type="number"
                min={0}
                max={100}
                value={g.share}
                onChange={(e) =>
                  change(g.id, { share: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })
                }
                className="h-8 w-[5rem]"
              />
              <span className="text-sm text-muted">%</span>
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Remove ${g.name}`}
                onClick={() => save(groups.filter((x) => x.id !== g.id))}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
            {/* One series of bars, length = share; the number is always written next to it */}
            <div className="mt-2 flex items-center gap-3">
              <div className="h-2.5 flex-1 rounded-full bg-panel" aria-hidden>
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${Math.min(100, g.share)}%` }}
                />
              </div>
              <span className="w-[7rem] text-right text-xs text-muted">
                {pop !== null ? `about ${Math.round((pop * g.share) / 100).toLocaleString()}` : ''}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            save([
              ...groups,
              { id: crypto.randomUUID(), name: 'New group', share: Math.max(0, 100 - total) },
            ])
          }
        >
          <Plus className="size-3.5" /> Add a group
        </Button>
        {groups.length > 0 && (
          <span
            className={cn(
              'text-sm tabular-nums',
              Math.abs(total - 100) > 1 ? 'text-warning' : 'text-muted',
            )}
          >
            Total {Math.round(total)}%
          </span>
        )}
      </div>
    </div>
  );
}

function Districts({
  data,
  selected,
  onSelect,
}: {
  data: SettlementDetail;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const [adding, setAdding] = useState<{ type: string; parentId: string } | null>(null);
  const inside = [...data.districts, ...data.establishments];
  const childrenOf = (pid: string) => inside.filter((e) => e.parentId === pid);

  return (
    <div className="mx-auto max-w-[48rem] px-4 sm:px-8 py-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <p className="mr-auto text-muted">
          Districts, and the inns, temples, shops and landmarks inside them. Each is a codex entry
          you can mention and pin on a map.
        </p>
        <Button
          size="sm"
          onClick={() => setAdding({ type: DISTRICT, parentId: data.settlement.id })}
        >
          <Plus className="size-3.5" /> District
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setAdding({ type: ESTABLISHMENT, parentId: data.settlement.id })}
        >
          <Plus className="size-3.5" /> Place
        </Button>
      </div>
      {inside.length === 0 ? (
        <EmptyState title="No districts or places yet">
          Start with the district your story visits first.
        </EmptyState>
      ) : (
        <ul className="rounded-card border bg-panel p-1">
          {childrenOf(data.settlement.id).map((e) => (
            <PlaceRow
              key={e.id}
              e={e}
              depth={0}
              inside={inside}
              selected={selected}
              onSelect={onSelect}
              onAddPlace={(pid) => setAdding({ type: ESTABLISHMENT, parentId: pid })}
            />
          ))}
        </ul>
      )}
      <AddPlaceDialog request={adding} onClose={() => setAdding(null)} onCreated={onSelect} />
    </div>
  );
}

function PlaceRow({
  e,
  depth,
  inside,
  selected,
  onSelect,
  onAddPlace,
}: {
  e: Entry;
  depth: number;
  inside: Entry[];
  selected: string | null;
  onSelect: (id: string) => void;
  onAddPlace: (parentId: string) => void;
}) {
  const children = inside.filter((x) => x.parentId === e.id);
  return (
    <>
      <li>
        <div
          className={cn(
            'group flex items-center gap-2 rounded-control px-2 py-1.5 hover:bg-surface',
            e.id === selected && 'bg-accent-soft',
          )}
          style={{ paddingLeft: `${0.5 + depth * 1.25}rem` }}
        >
          <Portrait
            shape={e.type === DISTRICT ? 'square' : 'hexagon'}
            name={e.name}
            image={assetUrl(e.image)}
            size="1.75rem"
          />
          <button
            type="button"
            onClick={() => onSelect(e.id)}
            className="min-w-0 flex-1 truncate text-left font-medium hover:text-accent"
          >
            {e.name}
          </button>
          <span className="text-sm text-muted">
            {[e.fields.kind, e.fields.wealth ?? e.fields.quality]
              .filter((x) => typeof x === 'string')
              .join(', ')}
          </span>
          {e.type === DISTRICT && (
            <Button
              variant="quiet"
              size="sm"
              className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
              onClick={() => onAddPlace(e.id)}
            >
              <Plus className="size-3.5" /> Place
            </Button>
          )}
        </div>
      </li>
      {children.map((c) => (
        <PlaceRow
          key={c.id}
          e={c}
          depth={depth + 1}
          inside={inside}
          selected={selected}
          onSelect={onSelect}
          onAddPlace={onAddPlace}
        />
      ))}
    </>
  );
}

function AddPlaceDialog({
  request,
  onClose,
  onCreated,
}: {
  request: { type: string; parentId: string } | null;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('');
  const create = useCodexMutation(codexApi.createEntry);
  const isDistrict = request?.type === DISTRICT;
  const kinds = isDistrict ? DISTRICT_KINDS : ESTABLISHMENT_KINDS;
  const submit = () =>
    request &&
    create.mutate(
      {
        type: request.type,
        name: name.trim(),
        parentId: request.parentId,
        fields: kind ? { kind } : {},
      },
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
      open={!!request}
      onOpenChange={(o) => !o && onClose()}
      title={isDistrict ? 'Add a district' : 'Add a place'}
      width="w-[26rem]"
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.trim() || create.isPending} onClick={submit}>
            {isDistrict ? 'Add district' : 'Add place'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <FieldRow label="Name">
          {(id) => (
            <Input
              id={id}
              autoFocus
              value={name}
              placeholder={isDistrict ? 'The Drowned Quarter' : 'The Gilded Gull'}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </FieldRow>
        <FieldRow label="Kind">
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Not set</option>
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </Select>
          )}
        </FieldRow>
      </div>
    </Dialog>
  );
}

function Services({ settlement, genre }: { settlement: Entry; genre: Genre }) {
  const { draft, setField } = useEntryDraft(settlement);
  const have = new Set(servicesOf(draft));
  const pop = populationOf(draft);
  const size = sizeCategory(pop);
  const list = servicesFor(genre);
  const sizes = [
    'Thorp',
    'Hamlet',
    'Village',
    'Small town',
    'Town',
    'Small city',
    'City',
    'Large city',
    'Metropolis',
  ];
  const expected = (from: string | null) =>
    !!from && !!size && sizes.indexOf(size) >= sizes.indexOf(from);
  const toggle = (name: string) =>
    setField('services', have.has(name) ? [...have].filter((x) => x !== name) : [...have, name]);
  const typical = pop !== null ? typicalBusinesses(genre, pop) : [];

  return (
    <div className="mx-auto grid max-w-[60rem] grid-cols-[1fr_20rem] gap-8 px-4 sm:px-8 py-6">
      <section>
        <h2 className="text-xl">What it has</h2>
        <p className="mb-3 text-sm text-muted">
          {size
            ? `Marked items are usual for a ${size.toLowerCase()}.`
            : 'Set a population to see what is usual for its size.'}
        </p>
        <ul className="grid grid-cols-2 gap-1.5">
          {list.map((s) => {
            const on = have.has(s.name);
            return (
              <li key={s.name}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(s.name)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-control border px-3 py-2 text-left',
                    on ? 'border-accent bg-accent-soft' : 'bg-surface hover:border-line-strong',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-4 shrink-0 items-center justify-center rounded-[3px] border',
                      on ? 'border-accent bg-accent text-on-accent' : 'border-line-strong',
                    )}
                  >
                    {on && <Check className="size-3" />}
                  </span>
                  <span className="flex-1">{s.name}</span>
                  {expected(s.expectedFrom) && !on && (
                    <span className="text-xs text-warning">Usual</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h2 className="text-xl">Typical for its size</h2>
        <p className="mb-3 text-sm text-muted">
          Rough counts from historical ratios, to help you fill the streets. Your world can differ.
        </p>
        {typical.length === 0 ? (
          <p className="text-sm text-muted">
            {pop === null ? 'Set a population first.' : 'Too small for most trades.'}
          </p>
        ) : (
          <table className="w-full text-sm">
            <tbody className="divide-y">
              {typical.map((t) => (
                <tr key={t.name}>
                  <td className="py-1.5">{t.name}</td>
                  <td className="py-1.5 text-right tabular-nums">
                    about {t.count.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Trade({ data }: { data: SettlementDetail }) {
  const entries = useEntries();
  const openEntry = useUi((s) => s.openEntry);
  const all = entries.data ?? [];
  const ids = placeIds(data);
  const currencies = all.filter((e) => e.type === 'currency');
  const parentOf = (pid: string) => all.find((e) => e.id === pid)?.parentId ?? null;
  const goods = all.filter((e) => e.type === TRADE_GOOD);
  const routes = all.filter(
    (r) =>
      r.type === TRADE_ROUTE && (ids.has(String(r.fields.from)) || ids.has(String(r.fields.to))),
  );
  const nameOf = (eid: unknown) => all.find((e) => e.id === eid)?.name ?? '?';

  if (!goods.length && !routes.length) {
    return (
      <EmptyState title="No trade yet">
        Add trade goods and routes in the Economy tool, and they will show here.
      </EmptyState>
    );
  }
  return (
    <div className="mx-auto max-w-[52rem] space-y-8 px-4 sm:px-8 py-6">
      <section>
        <h2 className="mb-2 text-xl">Prices here</h2>
        <div className="overflow-x-auto rounded-card border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-muted">
              <tr>
                {['Good', 'Price here', 'Made here'].map((h) => (
                  <th key={h} scope="col" className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {goods.map((g) => {
                const p = priceOf(g);
                const { factor } = localFactor(g, data.settlement.id, parentOf);
                const made =
                  Array.isArray(g.fields.producedAt) &&
                  g.fields.producedAt.some((x) => ids.has(String(x)));
                return (
                  <tr key={g.id}>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => openEntry(g.id)}
                        className="font-medium hover:text-accent"
                      >
                        {g.name}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      {p ? (
                        formatPrice({ ...p, amount: p.amount * factor }, currencies)
                      ) : (
                        <span className="text-muted">No price</span>
                      )}
                      {factor !== 1 && (
                        <span className="ml-1.5 text-xs text-muted">
                          ({Math.round(factor * 100)}% of usual)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">{made ? 'Yes' : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-xl">Trade routes</h2>
        {routes.length === 0 ? (
          <p className="text-sm text-muted">No routes reach here yet.</p>
        ) : (
          <ul className="space-y-1">
            {routes.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => openEntry(r.id)}
                  className="font-medium hover:text-accent"
                >
                  {r.name}
                </button>
                <span className="text-muted">
                  {' '}
                  from {nameOf(r.fields.from)} to {nameOf(r.fields.to)}
                  {typeof r.fields.mode === 'string' ? `, by ${r.fields.mode.toLowerCase()}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
