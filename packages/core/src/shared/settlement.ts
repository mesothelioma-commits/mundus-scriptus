import type { Entry, EntryTemplate, Genre } from './types.js';

/**
 * Settlement builder. Works on the settlements already in the codex (types "settlement" or
 * "place"), and adds districts and establishments as nested codex entries:
 * settlement -> district -> establishment. Population groups and services live in fields.
 */

export const DISTRICT = 'district';
export const ESTABLISHMENT = 'establishment';
/** Codex types the builder treats as settlements. */
export const SETTLEMENT_TYPES = ['settlement', 'place'];

export const WEALTH = ['Destitute', 'Poor', 'Modest', 'Comfortable', 'Wealthy', 'Opulent'] as const;

export const DISTRICT_KINDS = [
  'Residential',
  'Market',
  'Noble',
  'Temple',
  'Docks',
  'Craft',
  'Government',
  'Military',
  'Slums',
  'Foreign quarter',
  'Gardens',
  'Ruins',
  'Other',
];
export const ESTABLISHMENT_KINDS = [
  'Inn',
  'Tavern',
  'Shop',
  'Market stall',
  'Workshop',
  'Temple',
  'Guildhall',
  'Bank',
  'Bathhouse',
  'Theatre',
  'School',
  'Library',
  'Barracks',
  'Prison',
  'Manor',
  'Landmark',
  'Other',
];

export const SETTLEMENT_TEMPLATES: Omit<EntryTemplate, 'position' | 'builtIn'>[] = [
  {
    type: DISTRICT,
    label: 'District',
    plural: 'Districts',
    shape: 'square',
    nestable: true,
    fields: [
      { key: 'kind', label: 'Kind of district', kind: 'select', options: DISTRICT_KINDS },
      { key: 'wealth', label: 'Wealth', kind: 'select', options: [...WEALTH] },
      {
        key: 'character',
        label: 'What it is like',
        kind: 'longtext',
        help: 'Sounds, smells, who you meet, what you would never do here.',
      },
      { key: 'landmarks', label: 'Landmarks', kind: 'list' },
      { key: 'dangers', label: 'Dangers', kind: 'longtext' },
    ],
  },
  {
    type: ESTABLISHMENT,
    label: 'Establishment',
    plural: 'Establishments',
    shape: 'hexagon',
    nestable: true,
    fields: [
      { key: 'kind', label: 'Kind', kind: 'select', options: ESTABLISHMENT_KINDS },
      { key: 'owner', label: 'Run by', kind: 'entry' },
      {
        key: 'quality',
        label: 'Quality',
        kind: 'select',
        options: ['Squalid', 'Poor', 'Decent', 'Good', 'Excellent'],
      },
      { key: 'offers', label: 'What it offers', kind: 'longtext' },
      { key: 'secrets', label: 'Secrets', kind: 'longtext' },
    ],
  },
];

// Size

const SIZES: [number, string][] = [
  [20, 'Thorp'],
  [100, 'Hamlet'],
  [1000, 'Village'],
  [2000, 'Small town'],
  [5000, 'Town'],
  [12000, 'Small city'],
  [25000, 'City'],
  [100000, 'Large city'],
  [Infinity, 'Metropolis'],
];

/** The size a population usually means, e.g. 3,000 people is a town. */
export function sizeCategory(population: number | null): string | null {
  if (population === null || !Number.isFinite(population) || population < 0) return null;
  return SIZES.find(([max]) => population < max)![1];
}

const sizeRank = (name: string) => SIZES.findIndex(([, n]) => n === name);

// Population groups

export interface PopulationGroup {
  id: string;
  name: string;
  /** Percentage of the population, 0 to 100. */
  share: number;
}

export function populationOf(s: Entry): number | null {
  const p = s.fields.population;
  return typeof p === 'number' && Number.isFinite(p) && p >= 0 ? p : null;
}

export function groupsOf(s: Entry): PopulationGroup[] {
  const raw = s.fields.groups;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (g): g is PopulationGroup =>
      !!g &&
      typeof g === 'object' &&
      typeof g.id === 'string' &&
      typeof g.name === 'string' &&
      typeof g.share === 'number',
  );
}

export function servicesOf(s: Entry): string[] {
  const raw = s.fields.services;
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
}

// Services and typical businesses per genre

export interface Service {
  name: string;
  /** Smallest size at which most such places have it. */
  expectedFrom: string | null;
}

const MEDIEVAL_SERVICES: Service[] = [
  { name: 'Well or fresh water', expectedFrom: 'Thorp' },
  { name: 'Tavern', expectedFrom: 'Village' },
  { name: 'Shrine or temple', expectedFrom: 'Village' },
  { name: 'Smithy', expectedFrom: 'Village' },
  { name: 'Mill', expectedFrom: 'Village' },
  { name: 'Market', expectedFrom: 'Small town' },
  { name: 'Inn', expectedFrom: 'Small town' },
  { name: 'Healer', expectedFrom: 'Small town' },
  { name: 'Town watch', expectedFrom: 'Small town' },
  { name: 'Stables', expectedFrom: 'Small town' },
  { name: 'Walls', expectedFrom: 'Town' },
  { name: 'Guildhall', expectedFrom: 'Town' },
  { name: 'Moneychanger', expectedFrom: 'Town' },
  { name: 'Granary', expectedFrom: 'Town' },
  { name: 'Prison', expectedFrom: 'Town' },
  { name: 'Bathhouse', expectedFrom: 'Small city' },
  { name: 'Library', expectedFrom: 'City' },
  { name: 'Theatre', expectedFrom: 'City' },
  { name: 'School or academy', expectedFrom: 'City' },
  { name: 'Hospital', expectedFrom: 'City' },
  { name: 'Arena', expectedFrom: 'Large city' },
  { name: 'Docks', expectedFrom: null },
  { name: 'Magic shop', expectedFrom: null },
  { name: "Mages' tower", expectedFrom: null },
];

const SCIFI_SERVICES: Service[] = [
  { name: 'Life support and water', expectedFrom: 'Thorp' },
  { name: 'Power plant', expectedFrom: 'Hamlet' },
  { name: 'Cantina', expectedFrom: 'Village' },
  { name: 'Med clinic', expectedFrom: 'Village' },
  { name: 'Machine shop', expectedFrom: 'Village' },
  { name: 'Market', expectedFrom: 'Small town' },
  { name: 'Security post', expectedFrom: 'Small town' },
  { name: 'Comms relay', expectedFrom: 'Small town' },
  { name: 'Docking bay', expectedFrom: 'Small town' },
  { name: 'Hostel', expectedFrom: 'Town' },
  { name: 'Hydroponics', expectedFrom: 'Town' },
  { name: 'Bank or exchange', expectedFrom: 'Town' },
  { name: 'Hospital', expectedFrom: 'Small city' },
  { name: 'Data archive', expectedFrom: 'City' },
  { name: 'University', expectedFrom: 'City' },
  { name: 'Shipyard', expectedFrom: null },
  { name: 'Military base', expectedFrom: null },
];

const MODERN_SERVICES: Service[] = [
  { name: 'Grocery store', expectedFrom: 'Village' },
  { name: 'Cafe or diner', expectedFrom: 'Village' },
  { name: 'Church', expectedFrom: 'Village' },
  { name: 'School', expectedFrom: 'Small town' },
  { name: 'Police station', expectedFrom: 'Small town' },
  { name: 'Doctor', expectedFrom: 'Small town' },
  { name: 'Pharmacy', expectedFrom: 'Small town' },
  { name: 'Bank', expectedFrom: 'Town' },
  { name: 'Hotel', expectedFrom: 'Town' },
  { name: 'Hospital', expectedFrom: 'Small city' },
  { name: 'Library', expectedFrom: 'Town' },
  { name: 'University', expectedFrom: 'City' },
  { name: 'Airport', expectedFrom: 'Large city' },
  { name: 'Stadium', expectedFrom: 'Large city' },
  { name: 'Port', expectedFrom: null },
];

export function servicesFor(genre: Genre): Service[] {
  return genre === 'scifi'
    ? SCIFI_SERVICES
    : genre === 'modern'
      ? MODERN_SERVICES
      : MEDIEVAL_SERVICES;
}

/**
 * Typical businesses as "one per N people". The medieval ratios follow the classic
 * reconstructions of town trades; they are a starting point, not a rule.
 */
const MEDIEVAL_TRADES: [string, number][] = [
  ['Shoemakers', 150],
  ['Town guards', 150],
  ['Tailors', 250],
  ['Barbers', 350],
  ['Taverns', 400],
  ['Masons', 500],
  ['Carpenters', 550],
  ['Weavers', 600],
  ['Chandlers', 700],
  ['Bakers', 800],
  ['Butchers', 1200],
  ['Fishmongers', 1200],
  ['Blacksmiths', 1500],
  ['Physicians', 1700],
  ['Inns', 2000],
  ['Tanners', 2000],
  ['Scribes', 2000],
  ['Jewelers', 400 * 3],
  ['Magic shops', 2800],
  ['Booksellers', 6300],
  ['Priests', 30 * 40],
  ['Nobles', 200],
];

const SCIFI_TRADES: [string, number][] = [
  ['Food stalls', 200],
  ['Security officers', 150],
  ['Cantinas', 500],
  ['Mechanics', 600],
  ['Medics', 800],
  ['Hostels', 1500],
  ['Med clinics', 2500],
  ['Data brokers', 3000],
  ['Fuel depots', 5000],
];

const MODERN_TRADES: [string, number][] = [
  ['Restaurants', 400],
  ['Police officers', 400],
  ['Doctors', 600],
  ['Cafes', 800],
  ['Bars', 1500],
  ['Schools', 2000],
  ['Grocery stores', 2500],
  ['Churches', 2500],
  ['Pharmacies', 4000],
  ['Hotels', 5000],
];

/** Roughly how many of each business a place this size has. Very small counts are left out. */
export function typicalBusinesses(
  genre: Genre,
  population: number,
): { name: string; count: number }[] {
  const table =
    genre === 'scifi' ? SCIFI_TRADES : genre === 'modern' ? MODERN_TRADES : MEDIEVAL_TRADES;
  return table
    .map(([name, per]) => ({ name, count: Math.round(population / per) }))
    .filter((t) => t.count >= 1)
    .sort((a, b) => b.count - a.count);
}

// Consistency

export interface SettlementIssue {
  id: string;
  message: string;
}

export function settlementIssues(
  settlement: Entry,
  districts: Entry[],
  genre: Genre,
): SettlementIssue[] {
  const issues: SettlementIssue[] = [];
  const pop = populationOf(settlement);
  const size = sizeCategory(pop);
  if (pop === null)
    issues.push({
      id: 'population',
      message: `${settlement.name} has no population yet, so its size can’t be judged.`,
    });

  const groups = groupsOf(settlement);
  if (groups.length) {
    const total = groups.reduce((n, g) => n + g.share, 0);
    if (Math.abs(total - 100) > 1)
      issues.push({
        id: 'shares',
        message: `Population groups add up to ${Math.round(total)}%, not 100%.`,
      });
  }

  if (size && sizeRank(size) >= sizeRank('Small city') && districts.length === 0) {
    issues.push({
      id: 'districts',
      message: `A place of ${pop!.toLocaleString()} people usually has districts. Where do the rich and poor live?`,
    });
  }

  if (size) {
    const have = new Set(servicesOf(settlement));
    const missing = servicesFor(genre)
      .filter(
        (s) => s.expectedFrom && sizeRank(size) >= sizeRank(s.expectedFrom) && !have.has(s.name),
      )
      .map((s) => s.name.toLowerCase());
    // One item, not one per service: the list is a nudge, not a stack of errors.
    if (missing.length) {
      issues.push({
        id: 'services',
        message: `Usual for a ${size.toLowerCase()} but not listed: ${missing.join(', ')}.`,
      });
    }
  }
  return issues;
}

export interface SettlementDetail {
  settlement: Entry;
  /** Districts at any depth inside the settlement. */
  districts: Entry[];
  /** Establishments at any depth inside the settlement. */
  establishments: Entry[];
}
