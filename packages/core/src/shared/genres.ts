import type { EntryTemplate, FieldDef, Genre } from './types.js';

/**
 * Genre packs: the entry types and fields a new world starts with.
 * Users can edit, add and delete types afterwards; these are only starting points.
 */

type TemplateSeed = Omit<EntryTemplate, 'position' | 'builtIn'>;

const f = (
  key: string,
  label: string,
  kind: FieldDef['kind'] = 'text',
  extra: Partial<FieldDef> = {},
): FieldDef => ({
  key,
  label,
  kind,
  ...extra,
});

/** The fields every character has, whatever the genre. Genres add their own on top. */
const CHARACTER_CORE: FieldDef[] = [
  f('role', 'Role in story', 'select', {
    options: ['Protagonist', 'Antagonist', 'Deuteragonist', 'Supporting', 'Minor', 'Mentioned'],
  }),
  f('age', 'Age'),
  f('pronouns', 'Pronouns'),
  f('occupation', 'Occupation'),
  f('appearance', 'Appearance', 'longtext'),
  f('personality', 'Personality', 'longtext'),
  f('wants', 'What they want', 'longtext'),
  f('fears', 'What they fear', 'longtext'),
  f('need', 'Inner need', 'longtext'),
  f('lie', 'The lie they believe', 'longtext'),
  f('contradiction', 'Contradiction', 'longtext'),
  f('secret', 'Secret', 'longtext'),
  f('backstory', 'Backstory', 'longtext'),
  f('voice', 'Voice and mannerisms', 'longtext'),
  f('home', 'Home', 'entry'),
  f('affiliations', 'Affiliations', 'entries'),
  f('arc', 'Character arc', 'longtext'),
];

/** The fields every general "place" type has. */
const PLACE_CORE: FieldDef[] = [
  f('kind', 'Kind', 'select', {
    options: ['City', 'Neighborhood', 'Building', 'Home', 'Business', 'Landmark'],
  }),
  f('address', 'Address or area'),
  f('atmosphere', 'Atmosphere', 'longtext'),
  f('significance', 'Significance', 'longtext'),
];

/**
 * Standard fields by entry type. Worlds made before a type had all of these get the missing
 * ones added once (see `WorldHandle.addStandardFields`), so every world is equally complete.
 */
export const STANDARD_FIELDS: Record<string, FieldDef[]> = {
  character: CHARACTER_CORE,
  place: PLACE_CORE,
};

/**
 * Standard fields added in later versions, by upgrade version. Existing worlds get each
 * version's fields once; a field the writer deleted before then is never put back.
 */
export const STANDARD_FIELDS_ADDED: Record<number, Record<string, string[]>> = {
  2: { character: ['need', 'lie', 'contradiction', 'secret'] },
};
export const STANDARD_FIELDS_VERSION = 2;

const character = (extraFields: FieldDef[] = []): TemplateSeed => ({
  type: 'character',
  label: 'Character',
  plural: 'Characters',
  shape: 'circle',
  nestable: false,
  // Genre fields go before the arc, which reads best last.
  fields: [...CHARACTER_CORE.slice(0, -1), ...extraFields, CHARACTER_CORE.at(-1)!],
});

const PACKS: Record<Genre, TemplateSeed[]> = {
  fantasy: [
    character([f('species', 'Species or people'), f('magic', 'Magical ability', 'longtext')]),
    {
      type: 'region',
      label: 'Region',
      plural: 'Regions',
      shape: 'square',
      nestable: true,
      fields: [
        f('kind', 'Kind', 'select', {
          options: ['Continent', 'Kingdom', 'Province', 'Wilds', 'Sea', 'Island', 'Realm'],
        }),
        f('climate', 'Climate'),
        f('terrain', 'Terrain', 'longtext'),
        f('ruler', 'Ruled by', 'entry'),
        f('peoples', 'Peoples', 'list'),
        f('resources', 'Resources', 'list'),
        f('history', 'History', 'longtext'),
      ],
    },
    {
      type: 'settlement',
      label: 'Settlement',
      plural: 'Settlements',
      shape: 'square',
      nestable: true,
      fields: [
        f('size', 'Size', 'select', {
          options: ['Hamlet', 'Village', 'Town', 'City', 'Metropolis', 'Capital'],
        }),
        f('population', 'Population', 'number'),
        f('government', 'Government'),
        f('ruler', 'Ruled by', 'entry'),
        f('economy', 'Economy and trade', 'longtext'),
        f('districts', 'Districts', 'list'),
        f('landmarks', 'Landmarks', 'list'),
        f('defenses', 'Defenses', 'longtext'),
        f('culture', 'Culture and customs', 'longtext'),
        f('history', 'History', 'longtext'),
      ],
    },
    {
      type: 'faction',
      label: 'Faction',
      plural: 'Factions',
      shape: 'shield',
      nestable: true,
      fields: [
        f('kind', 'Kind', 'select', {
          options: [
            'Kingdom',
            'Noble house',
            'Guild',
            'Order',
            'Religion',
            'Cult',
            'Company',
            'Band',
          ],
        }),
        f('leader', 'Leader', 'entry'),
        f('seat', 'Seat of power', 'entry'),
        f('goals', 'Goals', 'longtext'),
        f('structure', 'Structure and ranks', 'longtext'),
        f('allies', 'Allies', 'entries'),
        f('enemies', 'Enemies', 'entries'),
        f('symbol', 'Symbol and colors'),
      ],
    },
    {
      type: 'item',
      label: 'Item',
      plural: 'Items',
      shape: 'hexagon',
      nestable: false,
      fields: [
        f('kind', 'Kind', 'select', {
          options: ['Weapon', 'Artifact', 'Relic', 'Tool', 'Text', 'Treasure'],
        }),
        f('owner', 'Current owner', 'entry'),
        f('origin', 'Origin', 'longtext'),
        f('powers', 'Powers or properties', 'longtext'),
      ],
    },
    {
      type: 'creature',
      label: 'Creature',
      plural: 'Creatures',
      shape: 'hexagon',
      nestable: false,
      fields: [
        f('habitat', 'Habitat'),
        f('size', 'Size'),
        f('temperament', 'Temperament'),
        f('abilities', 'Abilities', 'longtext'),
        f('lore', 'Lore', 'longtext'),
      ],
    },
    {
      type: 'deity',
      label: 'Deity',
      plural: 'Deities',
      shape: 'diamond',
      nestable: false,
      fields: [
        f('domains', 'Domains', 'list'),
        f('symbol', 'Symbol'),
        f('worshippers', 'Worshippers', 'entries'),
        f('myths', 'Myths', 'longtext'),
      ],
    },
    {
      type: 'lore',
      label: 'Lore',
      plural: 'Lore',
      shape: 'diamond',
      nestable: true,
      fields: [
        f('kind', 'Kind', 'select', {
          options: ['Event', 'Legend', 'Custom', 'Language', 'Concept'],
        }),
        f('details', 'Details', 'longtext'),
      ],
    },
  ],
  scifi: [
    character([f('species', 'Species'), f('augmentations', 'Augmentations', 'longtext')]),
    {
      type: 'planet',
      label: 'Planet',
      plural: 'Planets',
      shape: 'circle',
      nestable: true,
      fields: [
        f('system', 'Star system'),
        f('classification', 'Classification', 'select', {
          options: ['Terrestrial', 'Ocean', 'Desert', 'Ice', 'Gas giant', 'Moon', 'Habitat'],
        }),
        f('gravity', 'Gravity'),
        f('atmosphere', 'Atmosphere'),
        f('population', 'Population', 'number'),
        f('government', 'Government', 'entry'),
        f('resources', 'Resources', 'list'),
        f('history', 'History', 'longtext'),
      ],
    },
    {
      type: 'settlement',
      label: 'Settlement',
      plural: 'Settlements',
      shape: 'square',
      nestable: true,
      fields: [
        f('kind', 'Kind', 'select', {
          options: ['City', 'Station', 'Colony', 'Outpost', 'Arcology', 'Ship-city'],
        }),
        f('population', 'Population', 'number'),
        f('government', 'Government'),
        f('economy', 'Economy', 'longtext'),
        f('districts', 'Districts or decks', 'list'),
        f('culture', 'Culture', 'longtext'),
      ],
    },
    {
      type: 'faction',
      label: 'Faction',
      plural: 'Factions',
      shape: 'shield',
      nestable: true,
      fields: [
        f('kind', 'Kind', 'select', {
          options: ['Government', 'Corporation', 'Military', 'Rebellion', 'Syndicate', 'Religion'],
        }),
        f('leader', 'Leader', 'entry'),
        f('headquarters', 'Headquarters', 'entry'),
        f('goals', 'Goals', 'longtext'),
        f('structure', 'Structure', 'longtext'),
        f('allies', 'Allies', 'entries'),
        f('rivals', 'Rivals', 'entries'),
      ],
    },
    {
      type: 'ship',
      label: 'Ship',
      plural: 'Ships',
      shape: 'diamond',
      nestable: false,
      fields: [
        f('class', 'Class'),
        f('crew', 'Crew complement', 'number'),
        f('captain', 'Captain', 'entry'),
        f('propulsion', 'Propulsion'),
        f('armament', 'Armament', 'longtext'),
        f('history', 'Service history', 'longtext'),
      ],
    },
    {
      type: 'technology',
      label: 'Technology',
      plural: 'Technologies',
      shape: 'hexagon',
      nestable: true,
      fields: [
        f('field', 'Field'),
        f('principle', 'How it works', 'longtext'),
        f('limits', 'Limits and costs', 'longtext'),
        f('availability', 'Who has it', 'longtext'),
        f('impact', 'Impact on society', 'longtext'),
      ],
    },
    {
      type: 'species',
      label: 'Species',
      plural: 'Species',
      shape: 'hexagon',
      nestable: false,
      fields: [
        f('homeworld', 'Homeworld', 'entry'),
        f('biology', 'Biology', 'longtext'),
        f('culture', 'Culture', 'longtext'),
        f('lifespan', 'Lifespan'),
      ],
    },
  ],
  modern: [
    character([f('contact', 'How they connect to others', 'longtext')]),
    {
      type: 'place',
      label: 'Place',
      plural: 'Places',
      shape: 'square',
      nestable: true,
      fields: PLACE_CORE,
    },
    {
      type: 'organization',
      label: 'Organization',
      plural: 'Organizations',
      shape: 'shield',
      nestable: true,
      fields: [
        f('kind', 'Kind'),
        f('leader', 'Leader', 'entry'),
        f('purpose', 'Purpose', 'longtext'),
        f('members', 'Members', 'entries'),
      ],
    },
    {
      type: 'item',
      label: 'Item',
      plural: 'Items',
      shape: 'hexagon',
      nestable: false,
      fields: [f('owner', 'Owner', 'entry'), f('significance', 'Significance', 'longtext')],
    },
  ],
  // Blank worlds start with fewer types, not thinner ones: characters and places are as
  // complete as in any genre.
  blank: [
    character(),
    {
      type: 'place',
      label: 'Place',
      plural: 'Places',
      shape: 'square',
      nestable: true,
      fields: [...PLACE_CORE, f('history', 'History', 'longtext')],
    },
  ],
};

export const GENRES: { id: Genre; label: string; description: string }[] = [
  {
    id: 'fantasy',
    label: 'Fantasy',
    description: 'Characters, regions, settlements, factions, items, creatures, deities and lore.',
  },
  {
    id: 'scifi',
    label: 'Science fiction',
    description: 'Characters, planets, settlements, factions, ships, technologies and species.',
  },
  {
    id: 'modern',
    label: 'Contemporary',
    description: 'Characters, places, organizations and items.',
  },
  {
    id: 'blank',
    label: 'Blank',
    description: 'Characters and places, with every detail field. Build your own types.',
  },
];

export function genrePack(genre: Genre): EntryTemplate[] {
  return PACKS[genre].map((t, i) => ({ ...t, position: i, builtIn: true }));
}
