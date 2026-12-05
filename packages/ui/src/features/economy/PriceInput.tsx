import { useState } from 'react';
import { denominations, type Entry, type Price } from '@wb/core/shared';
import { Input, Select } from '@/components/ui/Field';

/** An amount in a chosen currency and denomination: "3 shillings", "40 credits". */
export function PriceInput({
  value,
  currencies,
  onChange,
  label,
}: {
  value: Price | null;
  currencies: Entry[];
  onChange: (p: Price | null) => void;
  label: string;
}) {
  const currency = currencies.find((c) => c.id === value?.currencyId) ?? currencies[0];
  const denoms = currency ? denominations(currency) : [];
  const [text, setText] = useState(value ? String(value.amount) : '');
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setText(value ? String(value.amount) : '');
  }
  if (!currency) return <p className="text-sm text-muted">Add a currency first.</p>;

  const base = value ?? { amount: 0, currencyId: currency.id, denom: denoms[0]!.name };
  const emit = (patch: Partial<Price>) => onChange({ ...base, ...patch });

  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="sr-only">{label}</legend>
      <Input
        aria-label={`${label}: amount`}
        inputMode="decimal"
        placeholder="Amount"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (!e.target.value.trim()) return onChange(null);
          const n = Number(e.target.value);
          if (Number.isFinite(n) && n >= 0) emit({ amount: n });
        }}
        className="w-[6.5rem]"
      />
      <Select
        aria-label={`${label}: coin`}
        value={base.denom}
        onChange={(e) => emit({ denom: e.target.value })}
        className="w-auto"
      >
        {denoms.map((d) => (
          <option key={d.name} value={d.name}>
            {d.plural || `${d.name}s`}
          </option>
        ))}
      </Select>
      {currencies.length > 1 && (
        <Select
          aria-label={`${label}: currency`}
          value={currency.id}
          onChange={(e) => {
            const c = currencies.find((x) => x.id === e.target.value)!;
            emit({ currencyId: c.id, denom: denominations(c)[0]!.name });
          }}
          className="w-auto"
        >
          {currencies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      )}
    </fieldset>
  );
}
