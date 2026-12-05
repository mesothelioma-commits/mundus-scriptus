import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import {
  currencyRate,
  denominations,
  formatPrice,
  localFactor,
  marketsOf,
  priceOf,
  type Denomination,
  type Entry,
  type Market,
} from '@wb/core/shared';
import { useEntries } from '@/lib/queries';
import { Button } from '@/components/ui/Button';
import { FieldRow, Input, Select } from '@/components/ui/Field';
import { EntryPicker } from '@/components/EntryPicker';
import { useEntryDraft } from '@/features/codex/useEntryDraft';
import { PriceInput } from './PriceInput';

/** A currency's coins and how it converts to the reference currency. */
export function CurrencyEditor({
  currency,
  reference,
}: {
  currency: Entry;
  reference: Entry | undefined;
}) {
  const { draft, setField } = useEntryDraft(currency);
  const denoms = (
    Array.isArray(draft.fields.denominations) ? draft.fields.denominations : denominations(draft)
  ) as Denomination[];
  const sorted = [...denoms].sort((a, b) => b.value - a.value);
  const largest = sorted[0];
  const isReference = !reference || reference.id === currency.id;

  const setDenoms = (next: Denomination[]) => setField('denominations', next);
  const change = (i: number, patch: Partial<Denomination>) =>
    setDenoms(denoms.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const move = (i: number, delta: number) => {
    const j = i + delta;
    if (j < 0 || j >= denoms.length) return;
    const next = [...denoms];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setDenoms(next);
  };

  // Exchange rate, phrased the way people think about it: one big coin of this = N coins of that.
  const refDenoms = reference ? denominations(reference) : [];
  const [refDenom, setRefDenom] = useState(refDenoms.at(-1)?.name ?? '');
  const rd = refDenoms.find((d) => d.name === refDenom) ?? refDenoms.at(-1);
  const worth =
    largest && reference && rd
      ? (largest.value * currencyRate(draft)) / (rd.value * currencyRate(reference))
      : 0;
  const [worthText, setWorthText] = useState(worth ? String(Number(worth.toPrecision(6))) : '');

  return (
    <section className="space-y-4 border-b px-4 pb-5" aria-label="Coins and exchange">
      <div>
        <h3 className="mb-1 text-md font-medium">Coins and notes</h3>
        <p className="mb-2 text-xs text-muted">
          Each is worth some number of the smallest one, which is worth 1.
        </p>
        <ul className="space-y-1.5">
          {denoms.map((d, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <Input
                aria-label={`Coin ${i + 1} name`}
                value={d.name}
                onChange={(e) => change(i, { name: e.target.value })}
                className="h-8 min-w-0 flex-1"
              />
              <Input
                aria-label={`Coin ${i + 1} plural`}
                placeholder={`${d.name}s`}
                value={d.plural ?? ''}
                onChange={(e) => change(i, { plural: e.target.value || undefined })}
                className="h-8 w-[6.5rem]"
              />
              <span className="text-xs text-muted">=</span>
              <Input
                aria-label={`Coin ${i + 1} value`}
                type="number"
                min={1}
                value={d.value}
                onChange={(e) =>
                  change(i, { value: Math.max(1, Math.round(Number(e.target.value) || 1)) })
                }
                className="h-8 w-[5.5rem]"
              />
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Move ${d.name} up`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Move ${d.name} down`}
                disabled={i === denoms.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown className="size-3.5" />
              </Button>
              <Button
                variant="quiet"
                size="icon-sm"
                aria-label={`Remove ${d.name}`}
                disabled={denoms.length === 1}
                onClick={() => setDenoms(denoms.filter((_, j) => j !== i))}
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
          onClick={() => setDenoms([...denoms, { name: 'new coin', value: 10 }])}
        >
          <Plus className="size-3.5" /> Add coin
        </Button>
      </div>

      {isReference ? (
        <p className="rounded-card bg-accent-soft px-3 py-2 text-sm">
          Other currencies are valued against this one.
        </p>
      ) : (
        reference &&
        largest && (
          <div className="flex flex-wrap items-center gap-2 rounded-card bg-accent-soft px-3 py-2 text-sm">
            <span>One {largest.name} is worth</span>
            <Input
              aria-label="Exchange rate"
              inputMode="decimal"
              value={worthText}
              onChange={(e) => {
                setWorthText(e.target.value);
                const n = Number(e.target.value);
                if (n > 0 && rd)
                  setField('rate', (n * rd.value * currencyRate(reference)) / largest.value);
              }}
              className="h-8 w-[6rem]"
            />
            <Select
              aria-label="Reference coin"
              value={rd?.name ?? ''}
              onChange={(e) => setRefDenom(e.target.value)}
              className="h-8 w-auto"
            >
              {refDenoms.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.plural || `${d.name}s`}
                </option>
              ))}
            </Select>
            <span>in {reference.name}</span>
          </div>
        )
      )}
    </section>
  );
}

/** A trade good's base price and how it changes from place to place. */
export function GoodPricing({ good, currencies }: { good: Entry; currencies: Entry[] }) {
  const { draft, setField } = useEntryDraft(good);
  const entries = useEntries();
  const markets = marketsOf(draft);
  const price = priceOf(draft);
  const nameOf = (id: string) => entries.data?.find((e) => e.id === id)?.name ?? 'Unknown place';
  const parentOf = (id: string) => entries.data?.find((e) => e.id === id)?.parentId ?? null;
  const setMarkets = (next: Market[]) => setField('markets', next);

  return (
    <section className="space-y-4 border-b px-4 pb-5" aria-label="Pricing">
      <FieldRow
        label="Base price"
        help={
          draft.fields.unit
            ? `Per ${String(draft.fields.unit)}.`
            : 'Set "Sold by the" below to name the unit.'
        }
      >
        {() => (
          <PriceInput
            label="Base price"
            value={price}
            currencies={currencies}
            onChange={(p) => setField('price', p)}
          />
        )}
      </FieldRow>

      <div>
        <h3 className="mb-1 text-md font-medium">Local prices</h3>
        <p className="mb-2 text-xs text-muted">
          Cheaper where it is made, dearer where it is scarce. A region’s price applies to the
          places inside it.
        </p>
        <ul className="space-y-1.5">
          {markets.map((m, i) => (
            <li key={m.placeId} className="rounded-card border bg-surface p-2">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-medium">{nameOf(m.placeId)}</span>
                <Input
                  aria-label={`Price at ${nameOf(m.placeId)} in percent`}
                  type="number"
                  min={1}
                  value={Math.round(m.factor * 100)}
                  onChange={(e) =>
                    setMarkets(
                      markets.map((x, j) =>
                        j === i
                          ? { ...x, factor: Math.max(1, Number(e.target.value) || 100) / 100 }
                          : x,
                      ),
                    )
                  }
                  className="h-8 w-[5rem]"
                />
                <span className="text-xs text-muted">% of base</span>
                <Button
                  variant="quiet"
                  size="icon-sm"
                  aria-label={`Remove ${nameOf(m.placeId)}`}
                  onClick={() => setMarkets(markets.filter((_, j) => j !== i))}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
              <Input
                aria-label={`Why at ${nameOf(m.placeId)}`}
                placeholder="Why? (salt pans nearby, under siege…)"
                value={m.note}
                onChange={(e) =>
                  setMarkets(markets.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))
                }
                className="mt-1.5 h-8 text-sm"
              />
              {price && (
                <p className="mt-1 text-xs text-muted">
                  Sells for{' '}
                  {formatPrice(
                    {
                      ...price,
                      amount: price.amount * localFactor(draft, m.placeId, parentOf).factor,
                    },
                    currencies,
                  )}
                </p>
              )}
            </li>
          ))}
        </ul>
        <EntryPicker
          exclude={[draft.id, ...markets.map((m) => m.placeId)]}
          onPick={(e) => setMarkets([...markets, { placeId: e.id, factor: 1, note: '' }])}
          trigger={
            <Button variant="secondary" size="sm" className="mt-2">
              <Plus className="size-3.5" /> Add a place
            </Button>
          }
        />
      </div>
    </section>
  );
}
