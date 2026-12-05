import type { Entry, EntryTemplate, FieldDef } from './types.js';

/**
 * Factions: the groups and peoples of a world (houses, guilds, faiths, armies, nations,
 * cultures). A faction is a codex entry; sub-factions nest under it. Who belongs and how the
 * factions stand with each other live in its fields, so they travel with the codex.
 */

export const FACTION = 'faction';

export const FACTION_KINDS = [
  'Kingdom or nation',
  'Noble house',
  'Tribe or clan',
  'People or culture',
  'Species',
  'Religion',
  'Cult',
  'Order',
  'Guild',
  'Company or corporation',
  'Military',
  'Rebellion',
  'Political party',
  'Syndicate',
  'Secret society',
  'Band',
  'Other',
];

/** How one faction stands with another. Overlord and vassal are each other's mirror. */
export const STANCES = [
  'Allied',
  'Friendly',
  'Neutral',
  'Wary',
  'Rival',
  'Hostile',
  'At war',
  'Overlord of',
  'Vassal of',
] as const;
export type Stance = (typeof STANCES)[number];

export const MIRROR: Record<Stance, Stance> = {
  Allied: 'Allied',
  Friendly: 'Friendly',
  Neutral: 'Neutral',
  Wary: 'Wary',
  Rival: 'Rival',
  Hostile: 'Hostile',
  'At war': 'At war',
  'Overlord of': 'Vassal of',
  'Vassal of': 'Overlord of',
};

/** A colour family for each stance: theme token names, never raw colours. */
export function stanceTone(
  s: Stance | null,
): 'success' | 'muted' | 'warning' | 'danger' | 'accent' {
  switch (s) {
    case 'Allied':
    case 'Friendly':
      return 'success';
    case 'Wary':
    case 'Rival':
      return 'warning';
    case 'Hostile':
    case 'At war':
      return 'danger';
    case 'Overlord of':
    case 'Vassal of':
      return 'accent';
    default:
      return 'muted';
  }
}

export const MEMBER_STATUSES = ['Active', 'Former', 'Secret', 'Exiled', 'Deceased'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export interface Member {
  id: string;
  /** The member: usually a character. */
  entryId: string;
  role: string;
  status: MemberStatus;
  note: string;
}

export interface Standing {
  factionId: string;
  stance: Stance;
  note: string;
}

const f = (
  key: string,
  label: string,
  kind: FieldDef['kind'] = 'text',
  extra: Partial<FieldDef> = {},
) => ({
  key,
  label,
  kind,
  ...extra,
});

export const FACTION_FIELDS: FieldDef[] = [
  f('kind', 'Kind', 'select', { options: FACTION_KINDS }),
  f('leader', 'Leader', 'entry'),
  f('headquarters', 'Headquarters', 'entry'),
  f('territory', 'Territory', 'entries', { help: 'Places they hold, live in or control.' }),
  f('size', 'Size', 'text', { help: 'A dozen sworn blades, forty thousand faithful…' }),
  f('founded', 'Founded'),
  f('goals', 'Goals', 'longtext'),
  f('beliefs', 'Beliefs and values', 'longtext'),
  f('structure', 'Structure and ranks', 'longtext'),
  f('resources', 'Resources and strength', 'longtext'),
  f('symbols', 'Symbols and colours', 'longtext'),
  f('customs', 'Customs and culture', 'longtext'),
  f('reputation', 'How others see them', 'longtext'),
  f('history', 'History', 'longtext'),
];

export const FACTION_TEMPLATE: Omit<EntryTemplate, 'position' | 'builtIn'> = {
  type: FACTION,
  label: 'Faction',
  plural: 'Factions',
  shape: 'shield',
  nestable: true,
  fields: FACTION_FIELDS,
};

const isStance = (s: unknown): s is Stance => STANCES.includes(s as Stance);

/** A faction's own members, as stored. */
export function membersOf(faction: Entry): Member[] {
  const raw = faction.fields.members;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
    .filter((m) => typeof m.entryId === 'string' && typeof m.id === 'string')
    .map((m) => ({
      id: m.id as string,
      entryId: m.entryId as string,
      role: typeof m.role === 'string' ? m.role : '',
      status: MEMBER_STATUSES.includes(m.status as MemberStatus)
        ? (m.status as MemberStatus)
        : 'Active',
      note: typeof m.note === 'string' ? m.note : '',
    }));
}

/** A faction's stated standings with others, as stored. */
export function standingsOf(faction: Entry): Standing[] {
  const raw = faction.fields.standings;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object')
    .filter((s) => typeof s.factionId === 'string' && isStance(s.stance))
    .map((s) => ({
      factionId: s.factionId as string,
      stance: s.stance as Stance,
      note: typeof s.note === 'string' ? s.note : '',
    }));
}

const ids = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];

/**
 * How `a` stands with `b`: what either of them says (mirrored when it is b's word), or failing
 * that, the older Allies and Rivals fields.
 */
export function standingBetween(a: Entry, b: Entry): Standing | null {
  const own = standingsOf(a).find((s) => s.factionId === b.id);
  if (own) return own;
  const theirs = standingsOf(b).find((s) => s.factionId === a.id);
  if (theirs) return { factionId: b.id, stance: MIRROR[theirs.stance], note: theirs.note };
  if (ids(a.fields.allies).includes(b.id) || ids(b.fields.allies).includes(a.id))
    return { factionId: b.id, stance: 'Allied', note: '' };
  if (ids(a.fields.rivals).includes(b.id) || ids(b.fields.rivals).includes(a.id))
    return { factionId: b.id, stance: 'Rival', note: '' };
  return null;
}

export interface Membership {
  faction: Entry;
  /** Null when the person only lists the faction among their affiliations. */
  member: Member | null;
}

/** Everyone in a faction: its member list, plus people who name it among their affiliations. */
export function rosterOf(faction: Entry, all: Entry[]): { entry: Entry; member: Member | null }[] {
  const byId = new Map(all.map((e) => [e.id, e]));
  const listed = membersOf(faction)
    .filter((m) => byId.has(m.entryId))
    .map((m) => ({ entry: byId.get(m.entryId)!, member: m as Member | null }));
  const seen = new Set(listed.map((l) => l.entry.id));
  const affiliated = all
    .filter((e) => !seen.has(e.id) && ids(e.fields.affiliations).includes(faction.id))
    .map((entry) => ({ entry, member: null }));
  return [...listed, ...affiliated];
}

/** The factions a person or thing belongs to. */
export function membershipsOf(entryId: string, all: Entry[]): Membership[] {
  const person = all.find((e) => e.id === entryId);
  const affiliations = new Set(ids(person?.fields.affiliations));
  return all
    .filter((e) => e.type === FACTION)
    .flatMap((faction): Membership[] => {
      const member = membersOf(faction).find((m) => m.entryId === entryId);
      if (member) return [{ faction, member }];
      return affiliations.has(faction.id) ? [{ faction, member: null }] : [];
    });
}
