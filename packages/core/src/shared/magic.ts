import type { Entry, EntryTemplate, Relation } from './types.js';

/**
 * Magic systems are built from codex entries of three built-in types, so every part of a
 * system can be mentioned while writing, found in search and related to anything else:
 *
 *   magic-system   (diamond)  the system itself; its sources and rules live in its fields
 *   magic-school   (hexagon)  disciplines, nested under a system (or another school)
 *   magic-ability  (star)     spells and powers, nested under a school
 *
 * School-to-school links (opposes, complements, requires) are codex relationships.
 */

export const MAGIC_SYSTEM = 'magic-system';
export const MAGIC_SCHOOL = 'magic-school';
export const MAGIC_ABILITY = 'magic-ability';

export const HARDNESS = ['Soft', 'Mostly soft', 'Balanced', 'Mostly hard', 'Hard'] as const;

export const RULE_KINDS = ['Law', 'Limit', 'Cost', 'Taboo'] as const;
export type RuleKind = (typeof RULE_KINDS)[number];

export interface MagicRule {
  id: string;
  kind: RuleKind;
  title: string;
  /** The rule itself, stated plainly. */
  statement: string;
  /** What happens when someone breaks or pushes against it. */
  consequence: string;
}

export interface MagicSource {
  id: string;
  name: string;
  kind: string;
  description: string;
  /** How it is gathered, replenished or run dry. */
  supply: string;
}

export const SOURCE_KINDS = [
  'Innate',
  'Ambient',
  'Divine',
  'Pact',
  'Artifact',
  'Material',
  'Technological',
  'Emotional',
  'Other',
];

export const SCHOOL_LINKS = ['opposes', 'complements', 'requires', 'grew out of'] as const;
export type SchoolLink = (typeof SCHOOL_LINKS)[number];

export const MAGIC_TEMPLATES: Omit<EntryTemplate, 'position' | 'builtIn'>[] = [
  {
    type: MAGIC_SYSTEM,
    label: 'Magic system',
    plural: 'Magic systems',
    shape: 'diamond',
    nestable: false,
    fields: [
      {
        key: 'hardness',
        label: 'Hard or soft',
        kind: 'select',
        options: [...HARDNESS],
        help: 'Hard magic has clear rules readers can predict; soft magic keeps its wonder.',
      },
      { key: 'source', label: 'Where the power comes from', kind: 'longtext' },
      { key: 'access', label: 'Who can use it', kind: 'longtext' },
      { key: 'learning', label: 'How it is learned', kind: 'longtext' },
      { key: 'costs', label: 'What it costs', kind: 'longtext' },
      { key: 'limits', label: 'What it cannot do', kind: 'longtext' },
      { key: 'drawbacks', label: 'Risks and side effects', kind: 'longtext' },
      {
        key: 'society',
        label: 'Place in society',
        kind: 'longtext',
        help: 'Laws, religion, guilds, fear and prestige.',
      },
      { key: 'history', label: 'History', kind: 'longtext' },
      {
        key: 'institutions',
        label: 'Institutions',
        kind: 'entries',
        help: 'Orders, academies and guilds that teach or police it.',
      },
      { key: 'artifacts', label: 'Notable artifacts', kind: 'entries' },
    ],
  },
  {
    type: MAGIC_SCHOOL,
    label: 'School of magic',
    plural: 'Schools of magic',
    shape: 'hexagon',
    nestable: true,
    fields: [
      {
        key: 'domain',
        label: 'Domain',
        kind: 'text',
        help: 'What it works on: fire, minds, time, metal…',
      },
      { key: 'philosophy', label: 'Philosophy', kind: 'longtext' },
      {
        key: 'practice',
        label: 'How it is practiced',
        kind: 'longtext',
        help: 'Gestures, words, rituals, tools.',
      },
      { key: 'ranks', label: 'Ranks and progression', kind: 'longtext' },
      { key: 'practitioners', label: 'Practitioners', kind: 'entries', entryType: 'character' },
      {
        key: 'signs',
        label: 'Signs of use',
        kind: 'longtext',
        help: 'What others see, hear or feel when it is used.',
      },
    ],
  },
  {
    type: MAGIC_ABILITY,
    label: 'Spell or ability',
    plural: 'Spells and abilities',
    shape: 'star',
    nestable: true,
    fields: [
      {
        key: 'tier',
        label: 'Tier',
        kind: 'number',
        help: 'Difficulty or power level, 1 being the simplest.',
      },
      { key: 'cost', label: 'Cost', kind: 'text' },
      {
        key: 'components',
        label: 'Components',
        kind: 'list',
        help: 'Words, gestures, materials, foci.',
      },
      { key: 'castingTime', label: 'Casting time', kind: 'text' },
      { key: 'range', label: 'Range', kind: 'text' },
      { key: 'duration', label: 'Duration', kind: 'text' },
      { key: 'effect', label: 'Effect', kind: 'longtext' },
      { key: 'counters', label: 'Counters and defenses', kind: 'longtext' },
      { key: 'risks', label: 'Risks when it goes wrong', kind: 'longtext' },
    ],
  },
];

/** A ready-made starting point; everything in it is ordinary, editable data. */
export interface MagicArchetype {
  id: string;
  label: string;
  description: string;
  fields: Record<string, string>;
  sources: Omit<MagicSource, 'id'>[];
  rules: Omit<MagicRule, 'id'>[];
  schools: {
    name: string;
    summary: string;
    domain: string;
    abilities: { name: string; summary: string; tier: number; cost: string }[];
  }[];
  /** Pairs of school names and how they relate. */
  links: [string, SchoolLink, string][];
}

export const MAGIC_ARCHETYPES: MagicArchetype[] = [
  {
    id: 'blank',
    label: 'Start from nothing',
    description: 'An empty system to build your own way.',
    fields: {},
    sources: [],
    rules: [],
    schools: [],
    links: [],
  },
  {
    id: 'elemental',
    label: 'Elemental',
    description:
      'Practitioners command the classical elements, each with its own temperament and price.',
    fields: {
      hardness: 'Mostly hard',
      source:
        'The elements themselves. A practitioner borrows from what is already present: fire must be near to be shaped.',
      costs:
        'Body heat, breath and stamina. Large workings leave the caster feverish or chilled for days.',
      limits: 'Nothing can be made from nothing. Living things resist being shaped.',
    },
    sources: [
      {
        name: 'The present elements',
        kind: 'Ambient',
        description: 'Fire, water, earth and air within reach of the caster.',
        supply: 'Depleted locally by heavy use; recovers with weather and time.',
      },
    ],
    rules: [
      {
        kind: 'Law',
        title: 'Nothing from nothing',
        statement: 'An element can only be shaped if it is already present.',
        consequence: 'Attempts draw on the caster’s own body instead.',
      },
      {
        kind: 'Cost',
        title: 'The body pays',
        statement: 'Every working spends the caster’s strength in proportion to its size.',
        consequence: 'Exhaustion, fever, frostbite, unconsciousness.',
      },
    ],
    schools: [
      {
        name: 'Pyromancy',
        summary: 'Shaping flame and heat.',
        domain: 'Fire',
        abilities: [
          {
            name: 'Kindle',
            summary: 'Light a flame from an ember.',
            tier: 1,
            cost: 'A breath of warmth',
          },
        ],
      },
      {
        name: 'Hydromancy',
        summary: 'Moving and stilling water.',
        domain: 'Water',
        abilities: [
          {
            name: 'Still the waves',
            summary: 'Calm water around a vessel.',
            tier: 2,
            cost: 'Chill to the bone',
          },
        ],
      },
      { name: 'Geomancy', summary: 'Stone, soil and metal.', domain: 'Earth', abilities: [] },
      { name: 'Aeromancy', summary: 'Wind, pressure and breath.', domain: 'Air', abilities: [] },
    ],
    links: [
      ['Pyromancy', 'opposes', 'Hydromancy'],
      ['Geomancy', 'opposes', 'Aeromancy'],
      ['Pyromancy', 'complements', 'Aeromancy'],
    ],
  },
  {
    id: 'runic',
    label: 'Runes and inscription',
    description: 'Power is written: runes carved, inked or sung bind meaning into the world.',
    fields: {
      hardness: 'Hard',
      source: 'Meaning itself. A correctly formed rune compels the world to agree with it.',
      learning:
        'Years of study in the forms and grammar of the runes; a single mistake changes the meaning.',
      costs: 'Time and precision. Materials matter: a rune in gold outlasts one in chalk.',
      limits: 'Runes act only on what they are inscribed on, or what touches it.',
    },
    sources: [
      {
        name: 'The Grammar',
        kind: 'Material',
        description: 'The rune-forms and the medium they are written in.',
        supply: 'Unlimited, but each rune fades as it is used.',
      },
    ],
    rules: [
      {
        kind: 'Law',
        title: 'Written to work',
        statement: 'A rune has no effect until it is complete.',
        consequence: 'Half-written runes do nothing, or something unintended.',
      },
      {
        kind: 'Limit',
        title: 'Touch binds',
        statement: 'A rune affects only its surface and what touches it.',
        consequence: '',
      },
    ],
    schools: [
      {
        name: 'Wardcraft',
        summary: 'Runes of protection and denial.',
        domain: 'Barriers',
        abilities: [
          {
            name: 'Threshold ward',
            summary: 'Bars a doorway to the uninvited.',
            tier: 2,
            cost: 'An hour of carving',
          },
        ],
      },
      {
        name: 'Bindings',
        summary: 'Runes that hold, seal and compel.',
        domain: 'Constraint',
        abilities: [],
      },
    ],
    links: [['Bindings', 'grew out of', 'Wardcraft']],
  },
  {
    id: 'pact',
    label: 'Pacts and divine favor',
    description:
      'Power is granted by gods, spirits or stranger patrons, and always on their terms.',
    fields: {
      hardness: 'Mostly soft',
      source: 'A patron who grants power in exchange for devotion, service or a price.',
      access: 'Anyone a patron chooses, or anyone desperate enough to bargain.',
      costs: 'Whatever the pact demands: worship, deeds, years of life, a name.',
      drawbacks: 'Patrons can withdraw favor, change terms, or call in debts at the worst moment.',
    },
    sources: [
      {
        name: 'The patron',
        kind: 'Pact',
        description: 'A god, spirit or entity that lends its power.',
        supply: 'At the patron’s pleasure.',
      },
    ],
    rules: [
      {
        kind: 'Law',
        title: 'Every gift has a price',
        statement: 'Power is never given freely.',
        consequence: 'Unpaid debts are collected, with interest.',
      },
      {
        kind: 'Taboo',
        title: 'Do not bargain twice',
        statement: 'Holding pacts with rival patrons is forbidden.',
        consequence: 'Both patrons turn on the bargainer.',
      },
    ],
    schools: [
      {
        name: 'Devotion',
        summary: 'Miracles granted to the faithful.',
        domain: 'Faith',
        abilities: [],
      },
      {
        name: 'Warlockry',
        summary: 'Power taken through bargains.',
        domain: 'Bargains',
        abilities: [],
      },
    ],
    links: [['Devotion', 'opposes', 'Warlockry']],
  },
  {
    id: 'psionic',
    label: 'Psionics and tech-magic',
    description: 'The mind or the machine: powers rooted in neurology, implants or exotic physics.',
    fields: {
      hardness: 'Hard',
      source: 'Trained or augmented minds, amplified by technology.',
      access: 'Those born with latent talent, or wealthy enough for implants.',
      costs: 'Neural strain, power cells, cooldown periods.',
      limits: 'Range falls off sharply; shielded or unconscious minds cannot be reached.',
    },
    sources: [
      {
        name: 'Latent talent',
        kind: 'Innate',
        description: 'Rare neural structures present from birth.',
        supply: 'Fixed; can be trained but not created.',
      },
      {
        name: 'Amplifier implants',
        kind: 'Technological',
        description: 'Hardware that boosts or grants ability.',
        supply: 'Power cells and maintenance.',
      },
    ],
    rules: [
      {
        kind: 'Limit',
        title: 'Inverse square',
        statement: 'Strength falls with the square of distance.',
        consequence: '',
      },
    ],
    schools: [
      {
        name: 'Telepathy',
        summary: 'Reading and sending thoughts.',
        domain: 'Minds',
        abilities: [],
      },
      {
        name: 'Telekinesis',
        summary: 'Moving matter without touch.',
        domain: 'Matter',
        abilities: [],
      },
    ],
    links: [],
  },
];

export interface MagicSystemDetail {
  system: Entry;
  /** Schools and sub-schools anywhere under the system. */
  schools: Entry[];
  /** Abilities anywhere under the system's schools. */
  abilities: Entry[];
  /** Relationships between this system's schools. */
  links: Relation[];
}
