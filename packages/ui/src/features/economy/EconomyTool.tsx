import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, Plus, Trash2, X } from 'lucide-react';
import {
  CURRENCY,
  TRADE_GOOD,
  TRADE_ROUTE,
  denominations,
  economyIssues,
  formatMoney,
  formatPrice,
  localFactor,
  marketsOf,
  priceOf,
  priceValue,
  toSmallest,
  type CostItem,
  type Entry,
  type Price,
} from '@wb/core/shared';
import {
  codexApi,
  useCodexMutation,
  useEconomy,
  useEntries,
  useSaveEconomySettings,
  type EconomyData,
} from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input, Select } from '@/components/ui/Field';
import { toastError } from '@/components/ui/Toast';
import { EntryDetail } from '@/features/codex/EntryDetail';
import { CurrencyEditor, GoodPricing } from './MoneyEditors';
import { PriceInput } from './PriceInput';
import { SidePane } from '@/components/ui/SidePane';

type Tab = 'overview' | 'currencies' | 'goods' | 'prices' | 'routes' | 'check';

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'currencies', label: 'Currencies' },
  { id: 'goods', label: 'Trade goods' },
  { id: 'prices', label: 'Prices by place' },
  { id: 'routes', label: 'Trade routes' },
  { id: 'check', label: 'Consistency check' },
];

export function EconomyTool() {
  const openTool = useUi((s) => s.openTool);
  const eco = useEconomy();
  const entries = useEntries();
  const [tab, setTab] = useState<Tab>('overview');
  const [selected, setSelected] = useState<string | null>(null);
  const create = useCodexMutation(codexApi.createEntry);

  if (eco.isPending) return <div aria-busy="true" className="h-full" />;
  if (eco.isError) return <div className="p-8 text-danger">{eco.error.message}</div>;
  const data = eco.data;
  const reference =
    data.currencies.find((c) => c.id === data.settings.referenceCurrencyId) ?? data.currencies[0];
  const nameOf = (id: string) => entries.data?.find((e) => e.id === id)?.name ?? 'Unknown';
  const issues = economyIssues(data.currencies, data.goods, data.routes, nameOf);
  const selectedEntry = [...data.currencies, ...data.goods, ...data.routes].find(
    (e) => e.id === selected,
  );

  const add = (type: string, name: string, fields: Record<string, unknown> = {}) =>
    create.mutate(
      { type, name, fields },
      { onSuccess: (e) => setSelected(e.id), onError: toastError },
    );

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b bg-surface px-4 sm:px-8 pt-3">
          <Button variant="quiet" size="sm" onClick={() => openTool(null)}>
            <ArrowLeft className="size-4" /> Tools
          </Button>
          <h1 className="mt-1 text-2xl sm:text-display">Economy</h1>
          <nav aria-label="Economy sections" className="mt-3 -mb-px flex gap-1 overflow-x-auto">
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
          {tab === 'overview' && <Overview data={data} reference={reference} />}
          {tab === 'currencies' && (
            <EntryTable
              title="Currencies"
              help="The money of your world. Each can have several coins or notes."
              entries={data.currencies}
              selected={selected}
              onSelect={setSelected}
              onAdd={() =>
                add(CURRENCY, 'New currency', {
                  denominations: [{ name: 'coin', value: 1 }],
                  rate: 1,
                })
              }
              addLabel="New currency"
              columns={[
                {
                  label: 'Coins',
                  render: (c) =>
                    denominations(c)
                      .map((d) => d.name)
                      .join(', '),
                },
                {
                  label: 'Issued by',
                  render: (c) =>
                    typeof c.fields.issuer === 'string' ? nameOf(c.fields.issuer) : '',
                },
                {
                  label: `Worth in ${reference?.name ?? 'reference'}`,
                  render: (c) => {
                    if (!reference || c.id === reference.id)
                      return c.id === reference?.id ? 'Reference currency' : '';
                    const top = denominations(c)[0]!;
                    const value = priceValue(
                      { amount: 1, currencyId: c.id, denom: top.name },
                      data.currencies,
                    )!;
                    return `1 ${top.name} = ${formatMoney(toSmallest(value, reference), reference)}`;
                  },
                },
              ]}
            />
          )}
          {tab === 'goods' && (
            <EntryTable
              title="Trade goods"
              help="What is made, bought and sold. Prices are shown in the reference currency."
              entries={data.goods}
              selected={selected}
              onSelect={setSelected}
              onAdd={() => add(TRADE_GOOD, 'New trade good', { category: 'Other' })}
              addLabel="New trade good"
              columns={[
                { label: 'Category', render: (g) => String(g.fields.category ?? '') },
                {
                  label: 'Base price',
                  render: (g) => {
                    const p = priceOf(g);
                    if (!p) return <span className="text-muted">Not set</span>;
                    const unit =
                      typeof g.fields.unit === 'string' && g.fields.unit
                        ? ` per ${g.fields.unit}`
                        : '';
                    return formatPrice(p, data.currencies, reference) + unit;
                  },
                },
                { label: 'Scarcity', render: (g) => String(g.fields.scarcity ?? '') },
                {
                  label: 'Produced in',
                  render: (g) =>
                    Array.isArray(g.fields.producedAt)
                      ? g.fields.producedAt.map((id) => nameOf(String(id))).join(', ')
                      : '',
                },
              ]}
            />
          )}
          {tab === 'prices' && (
            <PricesByPlace data={data} reference={reference} onSelect={setSelected} />
          )}
          {tab === 'routes' && (
            <EntryTable
              title="Trade routes"
              help="How goods move. Routes appear on any map where both ends are pinned."
              entries={data.routes}
              selected={selected}
              onSelect={setSelected}
              onAdd={() => add(TRADE_ROUTE, 'New trade route', { mode: 'Road' })}
              addLabel="New trade route"
              columns={[
                {
                  label: 'Between',
                  render: (r) => (
                    <span className="inline-flex items-center gap-1.5">
                      {typeof r.fields.from === 'string' ? nameOf(r.fields.from) : '?'}
                      <ArrowRight className="size-3.5 text-muted" aria-label="to" />
                      {typeof r.fields.to === 'string' ? nameOf(r.fields.to) : '?'}
                    </span>
                  ),
                },
                { label: 'By', render: (r) => String(r.fields.mode ?? '') },
                {
                  label: 'Carries',
                  render: (r) =>
                    Array.isArray(r.fields.goods)
                      ? r.fields.goods.map((id) => nameOf(String(id))).join(', ')
                      : '',
                },
                { label: 'Time', render: (r) => String(r.fields.travelTime ?? '') },
                { label: 'Risk', render: (r) => String(r.fields.risk ?? '') },
              ]}
            />
          )}
          {tab === 'check' && (
            <div className="mx-auto max-w-[48rem] px-4 sm:px-8 py-6">
              <p className="mb-4 text-muted">
                Loose ends in your economy. Fill them in, or leave them if the story doesn’t need
                them.
              </p>
              {issues.length === 0 ? (
                <p className="rounded-card border border-success p-4">
                  Everything is priced, produced and carried somewhere.
                </p>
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
                      <span className="flex-1">{i.message}</span>
                      {i.entryId && (
                        <Button variant="quiet" size="sm" onClick={() => setSelected(i.entryId!)}>
                          Fix
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {selectedEntry && (
        <SidePane
          open
          onOpenChange={(o) => !o && setSelected(null)}
          ownHeader
          title="Selected"
          ariaLabel="Selected"
          className="flex w-[27rem] shrink-0 flex-col border-l bg-panel"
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
          <div className="min-h-0 flex-1 overflow-y-auto pt-4">
            {selectedEntry.type === CURRENCY && (
              <CurrencyEditor
                key={selectedEntry.id}
                currency={selectedEntry}
                reference={reference}
              />
            )}
            {selectedEntry.type === TRADE_GOOD && (
              <GoodPricing
                key={selectedEntry.id}
                good={selectedEntry}
                currencies={data.currencies}
              />
            )}
            <EntryDetail
              key={`d-${selectedEntry.id}`}
              id={selectedEntry.id}
              compact
              onDeleted={() => setSelected(null)}
            />
          </div>
        </SidePane>
      )}
    </div>
  );
}

function EntryTable({
  title,
  help,
  entries,
  selected,
  onSelect,
  onAdd,
  addLabel,
  columns,
}: {
  title: string;
  help: string;
  entries: Entry[];
  selected: string | null;
  onSelect: (id: string) => void;
  onAdd: () => void;
  addLabel: string;
  columns: { label: string; render: (e: Entry) => React.ReactNode }[];
}) {
  return (
    <div className="px-4 sm:px-8 py-6">
      <div className="mb-4 flex items-start justify-between gap-4 max-sm:flex-wrap max-sm:gap-y-2">
        <p className="max-w-[40rem] text-muted">{help}</p>
        <Button onClick={onAdd}>
          <Plus className="size-4" /> {addLabel}
        </Button>
      </div>
      {entries.length === 0 ? (
        <EmptyState
          title={`No ${title.toLowerCase()} yet`}
          action={<Button onClick={onAdd}>{addLabel}</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-card border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Name
                </th>
                {columns.map((c) => (
                  <th key={c.label} scope="col" className="px-3 py-2 font-medium">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {entries.map((e) => (
                <tr
                  key={e.id}
                  onClick={() => onSelect(e.id)}
                  className={cn(
                    'cursor-pointer hover:bg-bg',
                    e.id === selected && 'bg-accent-soft',
                  )}
                >
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-left font-medium hover:text-accent"
                      onClick={() => onSelect(e.id)}
                    >
                      {e.name}
                    </button>
                  </td>
                  {columns.map((c) => (
                    <td key={c.label} className="px-3 py-2">
                      {c.render(e)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Overview({ data, reference }: { data: EconomyData; reference: Entry | undefined }) {
  const save = useSaveEconomySettings();
  const [showIn, setShowIn] = useState<string>('');
  const [convert, setConvert] = useState<Price | null>(null);
  const display = data.currencies.find((c) => c.id === showIn);
  const s = data.settings;

  const setItems = (costOfLiving: CostItem[]) =>
    save.mutate({ ...s, costOfLiving }, { onError: toastError });
  const change = (id: string, patch: Partial<CostItem>) =>
    setItems(s.costOfLiving.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  return (
    <div className="mx-auto max-w-[60rem] space-y-10 px-4 sm:px-8 py-6">
      <section>
        <h2 className="mb-1 text-xl">Money</h2>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted">Values are compared in</span>
          <Select
            aria-label="Reference currency"
            value={reference?.id ?? ''}
            onChange={(e) =>
              save.mutate({ ...s, referenceCurrencyId: e.target.value }, { onError: toastError })
            }
            className="h-8 w-auto"
          >
            {data.currencies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="mt-4 rounded-card border bg-surface p-4">
          <h3 className="mb-2 font-medium">Converter</h3>
          <PriceInput
            label="Convert"
            value={convert}
            currencies={data.currencies}
            onChange={setConvert}
          />
          {convert && (
            <ul className="mt-3 space-y-1 text-sm">
              {data.currencies.map((c) => (
                <li key={c.id}>
                  <span className="text-muted">{c.name}: </span>
                  {formatPrice(convert, data.currencies, c, 3)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl">Cost of living</h2>
            <p className="text-sm text-muted">
              What everyday things cost. Handy when a character counts their coins.
            </p>
          </div>
          {data.currencies.length > 1 && (
            <label className="flex items-center gap-2 text-sm">
              <span className="text-muted">Also show in</span>
              <Select
                value={showIn}
                onChange={(e) => setShowIn(e.target.value)}
                className="h-8 w-auto"
              >
                <option value="">Nothing else</option>
                {data.currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </label>
          )}
        </div>
        <ul className="divide-y rounded-card border bg-surface">
          {s.costOfLiving.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <Input
                aria-label="Item"
                value={c.item}
                onChange={(e) => e.target.value.trim() && change(c.id, { item: e.target.value })}
                className="h-8 min-w-[12rem] flex-1"
              />
              <Input
                aria-label="Category"
                value={c.category}
                onChange={(e) => change(c.id, { category: e.target.value })}
                className="h-8 w-[8rem]"
              />
              <PriceInput
                label={c.item}
                value={c.price}
                currencies={data.currencies}
                onChange={(price) => change(c.id, { price })}
              />
              {display && c.price && (
                <span className="text-sm text-muted">
                  = {formatPrice(c.price, data.currencies, display)}
                </span>
              )}
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Remove ${c.item}`}
                onClick={() => setItems(s.costOfLiving.filter((x) => x.id !== c.id))}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          size="sm"
          className="mt-2"
          onClick={() =>
            setItems([
              ...s.costOfLiving,
              {
                id: crypto.randomUUID(),
                item: 'New item',
                category: '',
                price: reference
                  ? {
                      amount: 1,
                      currencyId: reference.id,
                      denom: denominations(reference).at(-1)!.name,
                    }
                  : null,
              },
            ])
          }
        >
          <Plus className="size-3.5" /> Add item
        </Button>
      </section>
    </div>
  );
}

/** Goods down the side, places across the top: the local price of everything, everywhere. */
function PricesByPlace({
  data,
  reference,
  onSelect,
}: {
  data: EconomyData;
  reference: Entry | undefined;
  onSelect: (id: string) => void;
}) {
  const entries = useEntries();
  const all = useMemo(() => entries.data ?? [], [entries.data]);
  const parentOf = (id: string) => all.find((e) => e.id === id)?.parentId ?? null;
  // Places anyone has set a price for or produces goods in, plus everything inside them.
  const placeIds = useMemo(() => {
    const roots = new Set<string>();
    for (const g of data.goods) {
      for (const m of marketsOf(g)) roots.add(m.placeId);
      if (Array.isArray(g.fields.producedAt))
        for (const p of g.fields.producedAt) roots.add(String(p));
    }
    const out = new Set(roots);
    for (const e of all) {
      let p = e.parentId;
      while (p) {
        if (roots.has(p)) out.add(e.id);
        p = all.find((x) => x.id === p)?.parentId ?? null;
      }
    }
    return [...out].filter((id) => all.some((e) => e.id === id && e.type !== TRADE_GOOD));
  }, [data.goods, all]);
  const name = (id: string) => all.find((e) => e.id === id)?.name ?? '?';

  if (!data.goods.length)
    return (
      <EmptyState title="No trade goods yet">
        Add goods and give them local prices to compare places here.
      </EmptyState>
    );
  if (!placeIds.length)
    return (
      <EmptyState title="No places priced yet">
        Open a trade good and add local prices or where it is produced.
      </EmptyState>
    );

  return (
    <div className="px-4 sm:px-8 py-6">
      <p className="mb-4 max-w-[44rem] text-muted">
        Local prices in {reference?.name ?? 'the reference currency'}. Places inherit prices from
        the region they are part of.
      </p>
      <div className="overflow-x-auto rounded-card border bg-surface">
        <table className="text-left text-sm">
          <thead className="border-b text-muted">
            <tr>
              <th scope="col" className="sticky left-0 bg-surface px-3 py-2 font-medium">
                Good
              </th>
              {placeIds.map((p) => (
                <th key={p} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                  {name(p)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.goods.map((g) => {
              const price = priceOf(g);
              return (
                <tr key={g.id}>
                  <th
                    scope="row"
                    className="sticky left-0 bg-surface px-3 py-2 text-left font-medium"
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(g.id)}
                      className="hover:text-accent"
                    >
                      {g.name}
                    </button>
                  </th>
                  {placeIds.map((p) => {
                    if (!price)
                      return (
                        <td key={p} className="px-3 py-2 text-muted">
                          No price
                        </td>
                      );
                    const { factor, from } = localFactor(g, p, parentOf);
                    return (
                      <td
                        key={p}
                        className="px-3 py-2 whitespace-nowrap"
                        title={from && from !== p ? `From ${name(from)}` : undefined}
                      >
                        {formatPrice(
                          { ...price, amount: price.amount * factor },
                          data.currencies,
                          reference,
                        )}
                        {factor !== 1 && (
                          <span
                            className={cn(
                              'ml-1.5 text-xs',
                              factor < 1 ? 'text-success' : 'text-danger',
                            )}
                          >
                            {factor < 1 ? 'cheaper' : 'dearer'}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
