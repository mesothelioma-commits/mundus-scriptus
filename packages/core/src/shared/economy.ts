import { z } from 'zod';
import type { Entry, EntryTemplate, Genre } from './types.js';

/**
 * Economy. Currencies, trade goods and trade routes are codex entries of built-in types, so
 * "crowns" or "the Salt Road" can be mentioned while writing. Structured data (denominations,
 * prices, local markets) lives in their fields; world-wide settings (reference currency and
 * the cost-of-living table) live in the world's key-value store.
 *
 * Money math: every currency counts in its smallest denomination (the penny). A currency's
 * `rate` is how many reference units one smallest unit is worth, which makes currencies
 * convertible into each other through the reference.
 */

export const CURRENCY = 'currency';
export const TRADE_GOOD = 'trade-good';
export const TRADE_ROUTE = 'trade-route';

export interface Denomination {
  name: string;
  /** Plural, e.g. "pennies". Falls back to name + "s". */
  plural?: string;
  /** How many of the currency's smallest unit this is worth. The smallest is 1. */
  value: number;
}

export interface Price {
  amount: number;
  currencyId: string;
  denom: string;
}

export interface Market {
  placeId: string;
  /** Multiplier on the base price: 0.5 is half price, 2 is double. */
  factor: number;
  note: string;
}

export const priceSchema = z.object({
  amount: z.number().nonnegative(),
  currencyId: z.string(),
  denom: z.string(),
});

export const costItemSchema = z.object({
  id: z.string(),
  item: z.string().trim().min(1).max(120),
  category: z.string().trim().max(60).default(''),
  price: priceSchema.nullable(),
});
export type CostItem = z.infer<typeof costItemSchema>;

export const economySettingsSchema = z.object({
  referenceCurrencyId: z.string().nullable().default(null),
  costOfLiving: z.array(costItemSchema).default([]),
});
export type EconomySettings = z.infer<typeof economySettingsSchema>;

export const GOOD_CATEGORIES = [
  'Food',
  'Drink',
  'Textiles',
  'Metals',
  'Stone and timber',
  'Tools',
  'Weapons',
  'Luxuries',
  'Spices',
  'Livestock',
  'Magical',
  'Technology',
  'Fuel',
  'Medicine',
  'Other',
];
export const SCARCITY = ['Common', 'Uncommon', 'Rare', 'Very rare'] as const;
export const LEGALITY = ['Legal', 'Taxed', 'Restricted', 'Contraband'] as const;
export const ROUTE_MODES = [
  'Road',
  'Caravan',
  'River',
  'Sea',
  'Air',
  'Portal',
  'Space lane',
] as const;
export const ROUTE_RISK = ['Safe', 'Some danger', 'Dangerous', 'Deadly'] as const;

export const ECONOMY_TEMPLATES: Omit<EntryTemplate, 'position' | 'builtIn'>[] = [
  {
    type: CURRENCY,
    label: 'Currency',
    plural: 'Currencies',
    shape: 'circle',
    nestable: false,
    fields: [
      { key: 'symbol', label: 'Symbol', kind: 'text' },
      { key: 'issuer', label: 'Issued by', kind: 'entry' },
      {
        key: 'material',
        label: 'What it is made of',
        kind: 'text',
        help: 'Gold, paper, shells, data…',
      },
      {
        key: 'reputation',
        label: 'Reputation',
        kind: 'longtext',
        help: 'Trusted, debased, counterfeited, refused abroad?',
      },
    ],
  },
  {
    type: TRADE_GOOD,
    label: 'Trade good',
    plural: 'Trade goods',
    shape: 'square',
    nestable: false,
    fields: [
      { key: 'category', label: 'Category', kind: 'select', options: GOOD_CATEGORIES },
      { key: 'unit', label: 'Sold by the', kind: 'text', help: 'sack, barrel, pound, ingot…' },
      { key: 'scarcity', label: 'Scarcity', kind: 'select', options: [...SCARCITY] },
      { key: 'legality', label: 'Legality', kind: 'select', options: [...LEGALITY] },
      { key: 'producedAt', label: 'Produced in', kind: 'entries' },
      { key: 'uses', label: 'Uses', kind: 'longtext' },
    ],
  },
  {
    type: TRADE_ROUTE,
    label: 'Trade route',
    plural: 'Trade routes',
    shape: 'diamond',
    nestable: false,
    fields: [
      { key: 'from', label: 'From', kind: 'entry' },
      { key: 'to', label: 'To', kind: 'entry' },
      { key: 'mode', label: 'Travel by', kind: 'select', options: [...ROUTE_MODES] },
      { key: 'goods', label: 'Goods carried', kind: 'entries', entryType: TRADE_GOOD },
      { key: 'travelTime', label: 'Travel time', kind: 'text' },
      { key: 'risk', label: 'Risk', kind: 'select', options: [...ROUTE_RISK] },
      { key: 'controlledBy', label: 'Controlled by', kind: 'entry' },
      { key: 'tolls', label: 'Tolls and taxes', kind: 'text' },
      { key: 'dangers', label: 'Dangers', kind: 'longtext' },
    ],
  },
];

// Reading structured fields safely

export function denominations(currency: Entry): Denomination[] {
  const raw = currency.fields.denominations;
  const list = Array.isArray(raw)
    ? raw.filter(
        (d): d is Denomination =>
          !!d &&
          typeof d === 'object' &&
          typeof d.name === 'string' &&
          typeof d.value === 'number' &&
          d.value > 0,
      )
    : [];
  const sorted = [...list].sort((a, b) => b.value - a.value);
  return sorted.length ? sorted : [{ name: currency.name, value: 1 }];
}

export function currencyRate(currency: Entry): number {
  const r = currency.fields.rate;
  return typeof r === 'number' && r > 0 ? r : 1;
}

export function priceOf(good: Entry): Price | null {
  const p = priceSchema.safeParse(good.fields.price);
  return p.success ? p.data : null;
}

export function marketsOf(good: Entry): Market[] {
  const raw = good.fields.markets;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (m): m is Market =>
      !!m &&
      typeof m === 'object' &&
      typeof m.placeId === 'string' &&
      typeof m.factor === 'number' &&
      m.factor > 0,
  );
}

// Money math

const pluralOf = (d: Denomination) => d.plural || `${d.name}s`;

/** A price in reference units, or null if its currency is unknown. */
export function priceValue(price: Price, currencies: Entry[]): number | null {
  const c = currencies.find((x) => x.id === price.currencyId);
  if (!c) return null;
  const d = denominations(c).find((x) => x.name === price.denom) ?? denominations(c).at(-1)!;
  return price.amount * d.value * currencyRate(c);
}

/** Reference units expressed in a currency's smallest unit. */
export const toSmallest = (value: number, currency: Entry) => value / currencyRate(currency);

/**
 * "2 crowns, 5 shillings": an amount of smallest units broken into the largest denominations,
 * at most `parts` of them. Below one smallest unit it shows a decimal.
 */
export function formatMoney(smallest: number, currency: Entry, parts = 2): string {
  const denoms = denominations(currency);
  const unit = denoms.at(-1)!;
  if (smallest > 0 && smallest < 1) {
    return `${Number(smallest.toFixed(2))} ${pluralOf(unit)}`;
  }
  let rest = Math.round(smallest);
  const out: string[] = [];
  for (const d of denoms) {
    if (out.length >= parts) break;
    const n = Math.floor(rest / d.value);
    if (n > 0) {
      out.push(`${n.toLocaleString()} ${n === 1 ? d.name : pluralOf(d)}`);
      rest -= n * d.value;
    }
  }
  if (!out.length) return `0 ${pluralOf(unit)}`;
  return out.join(', ');
}

/** Format a price in another currency (or its own when `currency` is omitted). */
export function formatPrice(
  price: Price,
  currencies: Entry[],
  currency?: Entry,
  parts = 2,
): string {
  const own = currencies.find((c) => c.id === price.currencyId);
  const target = currency ?? own;
  const value = priceValue(price, currencies);
  if (!target || value === null) return 'Unknown currency';
  return formatMoney(toSmallest(value, target), target, parts);
}

/**
 * The price factor at a place: the nearest market set on the place or any place it is part
 * of (a region's price applies to its towns unless a town sets its own).
 */
export function localFactor(
  good: Entry,
  placeId: string,
  parentOf: (id: string) => string | null,
): { factor: number; from: string | null } {
  const markets = marketsOf(good);
  const seen = new Set<string>();
  let current: string | null = placeId;
  while (current && !seen.has(current)) {
    seen.add(current);
    const m = markets.find((x) => x.placeId === current);
    if (m) return { factor: m.factor, from: current };
    current = parentOf(current);
  }
  return { factor: 1, from: null };
}

// Starting points per genre

interface Starter {
  currency: { name: string; symbol: string; denominations: Denomination[] };
  costOfLiving: { item: string; category: string; amount: number; denom: string }[];
}

const FANTASY: Starter = {
  currency: {
    name: 'Crown',
    symbol: '♔',
    denominations: [
      { name: 'crown', value: 240 },
      { name: 'shilling', value: 12 },
      { name: 'penny', plural: 'pennies', value: 1 },
    ],
  },
  costOfLiving: [
    { item: 'Loaf of bread', category: 'Food', amount: 1, denom: 'penny' },
    { item: 'Mug of ale', category: 'Food', amount: 2, denom: 'penny' },
    { item: 'Hot meal at an inn', category: 'Food', amount: 6, denom: 'penny' },
    { item: 'Night at an inn', category: 'Lodging', amount: 1, denom: 'shilling' },
    { item: "Laborer's daily wage", category: 'Wages', amount: 8, denom: 'penny' },
    { item: "Craftsman's daily wage", category: 'Wages', amount: 2, denom: 'shilling' },
    { item: 'Pair of boots', category: 'Goods', amount: 8, denom: 'shilling' },
    { item: 'Sword', category: 'Goods', amount: 5, denom: 'crown' },
    { item: 'Riding horse', category: 'Goods', amount: 15, denom: 'crown' },
    { item: 'Passage on a merchant ship', category: 'Travel', amount: 3, denom: 'crown' },
  ],
};

const STARTERS: Record<Genre, Starter> = {
  fantasy: FANTASY,
  blank: FANTASY,
  scifi: {
    currency: {
      name: 'Credit',
      symbol: '₡',
      denominations: [
        { name: 'credit', value: 100 },
        { name: 'cent', value: 1 },
      ],
    },
    costOfLiving: [
      { item: 'Meal ration', category: 'Food', amount: 4, denom: 'credit' },
      { item: 'Transit fare', category: 'Travel', amount: 2, denom: 'credit' },
      { item: 'Night in a capsule hostel', category: 'Lodging', amount: 40, denom: 'credit' },
      { item: "Laborer's daily wage", category: 'Wages', amount: 120, denom: 'credit' },
      { item: "Engineer's daily wage", category: 'Wages', amount: 400, denom: 'credit' },
      { item: 'Sidearm', category: 'Goods', amount: 900, denom: 'credit' },
      { item: 'Used shuttle', category: 'Goods', amount: 60000, denom: 'credit' },
      { item: 'Interplanetary passage', category: 'Travel', amount: 2500, denom: 'credit' },
    ],
  },
  modern: {
    currency: {
      name: 'Dollar',
      symbol: '$',
      denominations: [
        { name: 'dollar', value: 100 },
        { name: 'cent', value: 1 },
      ],
    },
    costOfLiving: [
      { item: 'Cup of coffee', category: 'Food', amount: 4, denom: 'dollar' },
      { item: 'Bus fare', category: 'Travel', amount: 275, denom: 'cent' },
      { item: 'Hotel night', category: 'Lodging', amount: 150, denom: 'dollar' },
      { item: 'Monthly rent', category: 'Lodging', amount: 1800, denom: 'dollar' },
      { item: 'Day at minimum wage', category: 'Wages', amount: 90, denom: 'dollar' },
      { item: "Professional's day rate", category: 'Wages', amount: 400, denom: 'dollar' },
      { item: 'Used car', category: 'Goods', amount: 12000, denom: 'dollar' },
      { item: 'Domestic flight', category: 'Travel', amount: 350, denom: 'dollar' },
    ],
  },
};

export function economyStarter(genre: Genre): Starter {
  return STARTERS[genre];
}

// Consistency

export interface EconomyIssue {
  id: string;
  message: string;
  entryId?: string;
}

/** Gaps worth filling: unpriced goods, routes that go nowhere, currencies nobody issues. */
export function economyIssues(
  currencies: Entry[],
  goods: Entry[],
  routes: Entry[],
  names: (id: string) => string,
): EconomyIssue[] {
  const issues: EconomyIssue[] = [];
  for (const g of goods) {
    const p = priceOf(g);
    if (!p)
      issues.push({ id: `price-${g.id}`, message: `${g.name} has no base price.`, entryId: g.id });
    else if (!currencies.some((c) => c.id === p.currencyId))
      issues.push({
        id: `cur-${g.id}`,
        message: `${g.name} is priced in a currency that no longer exists.`,
        entryId: g.id,
      });
    const made = g.fields.producedAt;
    if (!Array.isArray(made) || made.length === 0)
      issues.push({ id: `made-${g.id}`, message: `Nowhere produces ${g.name}.`, entryId: g.id });
    else if (!routes.some((r) => Array.isArray(r.fields.goods) && r.fields.goods.includes(g.id))) {
      issues.push({
        id: `route-${g.id}`,
        message: `${g.name} is produced but no trade route carries it.`,
        entryId: g.id,
      });
    }
  }
  for (const r of routes) {
    if (typeof r.fields.from !== 'string' || typeof r.fields.to !== 'string') {
      issues.push({
        id: `ends-${r.id}`,
        message: `${r.name} is missing a start or an end.`,
        entryId: r.id,
      });
    } else if (r.fields.from === r.fields.to) {
      issues.push({
        id: `loop-${r.id}`,
        message: `${r.name} starts and ends at ${names(r.fields.from)}.`,
        entryId: r.id,
      });
    }
    if (!Array.isArray(r.fields.goods) || r.fields.goods.length === 0)
      issues.push({ id: `goods-${r.id}`, message: `${r.name} carries no goods.`, entryId: r.id });
  }
  for (const c of currencies) {
    if (typeof c.fields.issuer !== 'string')
      issues.push({ id: `issuer-${c.id}`, message: `Nobody issues the ${c.name}.`, entryId: c.id });
  }
  return issues;
}
