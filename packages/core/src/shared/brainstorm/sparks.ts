import type { Genre } from '../types.js';

/**
 * Sparks: random prompts for when ideas run dry. They recombine the writer's own codex with
 * word lists written for this app, so a draw is about *this* story. No AI; a seeded random
 * number generator means a draw can be shown again from its seed.
 */

export type SparkKind = 'whatif' | 'dice' | 'complication' | 'prompt';

export const SPARK_KINDS: { id: SparkKind; label: string; hint: string }[] = [
  { id: 'whatif', label: 'What if…', hint: 'A question built from your codex.' },
  { id: 'dice', label: 'Story dice', hint: 'Six draws to tie into one scene.' },
  { id: 'complication', label: 'Complication', hint: 'Something to go wrong.' },
  { id: 'prompt', label: 'Nudge', hint: 'A sideways instruction for when you’re stuck.' },
];

/** What a spark can draw from the codex: name and type of each usable entry. */
export interface SparkEntry {
  name: string;
  type: string;
}

export interface Spark {
  kind: SparkKind;
  seed: number;
  /** For dice: six labelled faces; otherwise one line. */
  text: string;
  faces?: { label: string; value: string }[];
}

/** mulberry32: small, fast, good enough for drawing prompts. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

const PEOPLE_TYPES = new Set(['character', 'deity', 'species', 'creature']);
const PLACE_TYPES = new Set([
  'place',
  'region',
  'settlement',
  'planet',
  'district',
  'establishment',
]);
const GROUP_TYPES = new Set(['faction', 'organization', 'government']);
const THING_TYPES = new Set(['item', 'ship', 'technology', 'lore', 'magic-ability', 'trade-good']);

const PEOPLE: Record<Genre, string[]> = {
  fantasy: [
    'a disgraced knight',
    'a hedge witch',
    'the youngest heir',
    'a bone-collector',
    'a river pilot',
    'a royal food-taster',
    'an exiled priest',
    'a smuggler with a debt',
  ],
  scifi: [
    'a stowaway',
    'a decommissioned soldier',
    'a station medic',
    'a salvage broker',
    'a colony’s last doctor',
    'an AI’s technician',
    'a diplomat’s child',
    'a long-haul pilot',
  ],
  modern: [
    'a night-shift nurse',
    'a retired detective',
    'a failing chef',
    'a teenage runaway',
    'a local politician',
    'an insurance investigator',
    'a wedding photographer',
    'an estranged sister',
  ],
  blank: [
    'a stranger',
    'an old friend',
    'a rival',
    'a child',
    'a messenger',
    'a thief',
    'a healer',
    'a liar',
  ],
};
const PLACES: Record<Genre, string[]> = {
  fantasy: [
    'a flooded chapel',
    'the border fort',
    'a night market',
    'a frozen pass',
    'the queen’s kitchens',
    'a lighthouse',
    'a ruined library',
    'a crossroads inn',
  ],
  scifi: [
    'a dead space station',
    'the hydroponics deck',
    'a mining colony',
    'a quarantine ward',
    'an orbital elevator',
    'a derelict freighter',
    'a terraforming camp',
    'a black-market dock',
  ],
  modern: [
    'a hospital car park',
    'a closed-down cinema',
    'a motorway services',
    'a family funeral',
    'a school reunion',
    'a ferry at night',
    'a boardroom',
    'a lakeside cabin',
  ],
  blank: [
    'a locked room',
    'a crowded station',
    'an empty house',
    'a hilltop',
    'a bridge',
    'a cellar',
    'a party',
    'a waiting room',
  ],
};
const THINGS: Record<Genre, string[]> = {
  fantasy: [
    'a cracked crown',
    'a letter sealed in wax',
    'a cursed coin',
    'a map with one place burned out',
    'a dragon’s tooth',
    'a stolen relic',
  ],
  scifi: [
    'a corrupted data core',
    'a stolen ID chip',
    'an alien seed',
    'a black box recording',
    'a prototype drive',
    'a cryo pod',
  ],
  modern: [
    'a voicemail',
    'a set of car keys',
    'an unsigned will',
    'a burner phone',
    'an old photograph',
    'a hospital wristband',
  ],
  blank: ['a key', 'a letter', 'a photograph', 'a weapon', 'a ring', 'a box'],
};
const GROUPS: Record<Genre, string[]> = {
  fantasy: ['the temple', 'the thieves’ guild', 'the crown', 'the old houses'],
  scifi: ['the corporation', 'the colony council', 'the fleet', 'the union'],
  modern: ['the police', 'the family business', 'the school board', 'the press'],
  blank: ['the authorities', 'the family', 'the others', 'the council'],
};

const ACTIONS = [
  'hides',
  'steals',
  'confesses',
  'escapes',
  'betrays',
  'rescues',
  'forgets',
  'bargains',
  'burns',
  'follows',
  'returns',
  'lies',
];
const EMOTIONS = [
  'jealousy',
  'relief',
  'shame',
  'longing',
  'dread',
  'pride',
  'grief',
  'tenderness',
  'fury',
  'guilt',
  'hope',
  'contempt',
];
const TWISTS = [
  'it was a test',
  'they already knew',
  'the wrong person was saved',
  'the ally is the cause',
  'it happened before',
  'the prize is worthless',
  'someone is watching',
  'the victim lied',
];

const WHAT_IF = [
  'What if {person} learned the truth about {place}?',
  'What if {person} had to choose between {person2} and {group}?',
  'What if {thing} turned up in {place}, where it should never be?',
  'What if {person} owed {person2} a debt they could never repay?',
  'What if {group} wanted {person} dead, and had a good reason?',
  'What if {person} and {person2} swapped places for a day?',
  'What if the thing {person} fears most is already true?',
  'What if {place} was not what everyone believed it to be?',
  'What if {person} was the only one who remembered {thing}?',
  'What if {person2} has been protecting {person} all along, badly?',
  'What if {person} got exactly what they wanted, and it ruined them?',
  'What if {group} is right, and {person} is wrong?',
  'What if {person} had to destroy {thing} to save {place}?',
  'What if someone else has been living {person}’s life?',
  'What if the story started a day later than you planned?',
  'What if {person} lied about one thing, early, and it grew?',
];

const COMPLICATIONS = [
  'The one person who can help refuses, for a reason that makes sense.',
  'A secret comes out at the worst possible moment.',
  'The plan works, but the wrong person benefits.',
  'An ally changes sides, and doesn’t hide it.',
  'Weather, illness or an accident takes away the easy way.',
  'The deadline moves closer.',
  'Someone innocent is caught in the middle.',
  'The hero gets what they asked for, not what they needed.',
  'A minor character makes a choice that changes everything.',
  'The thing they were searching for is already broken.',
  'Two goals the hero holds turn out to be incompatible.',
  'The villain offers a fair deal.',
  'An old promise is called in.',
  'Someone they love is hurt because of them.',
  'They are blamed for something they didn’t do, and can’t prove it.',
  'They succeed, and it makes everything worse.',
  'The map, message or memory they trusted is wrong.',
  'A rival reaches the goal first.',
  'Their greatest strength becomes the problem.',
  'The truth would save them but destroy someone else.',
];

const PROMPTS = [
  'Write the scene from the point of view of whoever has the most to lose.',
  'Cut the first paragraph. Start where the trouble starts.',
  'Move the scene somewhere uncomfortable.',
  'Give the quietest character the last word.',
  'What is nobody in this scene saying?',
  'Make it smaller: one room, two people, one object.',
  'Make it bigger: what would make this matter to a whole city?',
  'Let the character want the opposite for a page.',
  'Write the argument they have been avoiding.',
  'Replace the dialogue with action. Then put back only the best line.',
  'What happened an hour before this scene? Start there.',
  'Have someone arrive who shouldn’t be here.',
  'Write the ending first, then walk back.',
  'Describe the room the way your narrator would if they were afraid.',
  'Give the antagonist a moment of kindness.',
  'Which detail would a reader remember tomorrow? Add one.',
  'Ask what the character would do if they were braver. Then worse.',
  'Write it badly, quickly, all the way through.',
  'Take away the thing the character relies on most.',
  'Change the time of day and see what else changes.',
];

function pick<T>(rand: () => number, list: T[]): T {
  return list[Math.floor(rand() * list.length)]!;
}

/** Pick a name of the right kind from the codex half the time (when there is one), else a list. */
function draw(
  rand: () => number,
  entries: SparkEntry[],
  types: Set<string>,
  fallback: string[],
  avoid?: string,
): string {
  const own = entries.filter((e) => types.has(e.type) && e.name !== avoid);
  if (own.length && rand() < 0.65) return pick(rand, own).name;
  return pick(
    rand,
    fallback.filter((f) => f !== avoid).length ? fallback.filter((f) => f !== avoid) : fallback,
  );
}

/** Draw one spark. The same kind, seed, entries and genre always give the same spark. */
export function drawSpark(
  kind: SparkKind,
  seed: number,
  entries: SparkEntry[],
  genre: Genre = 'blank',
): Spark {
  const rand = seededRandom(seed);
  const person = () => draw(rand, entries, PEOPLE_TYPES, PEOPLE[genre]);
  if (kind === 'whatif') {
    const p1 = person();
    const values: Record<string, string> = {
      person: p1,
      person2: draw(rand, entries, PEOPLE_TYPES, PEOPLE[genre], p1),
      place: draw(rand, entries, PLACE_TYPES, PLACES[genre]),
      thing: draw(rand, entries, THING_TYPES, THINGS[genre]),
      group: draw(rand, entries, GROUP_TYPES, GROUPS[genre]),
    };
    const text = pick(rand, WHAT_IF).replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? k);
    return { kind, seed, text: text.charAt(0).toUpperCase() + text.slice(1) };
  }
  if (kind === 'dice') {
    const faces = [
      { label: 'Who', value: person() },
      { label: 'Where', value: draw(rand, entries, PLACE_TYPES, PLACES[genre]) },
      { label: 'Object', value: draw(rand, entries, THING_TYPES, THINGS[genre]) },
      { label: 'Action', value: pick(rand, ACTIONS) },
      { label: 'Feeling', value: pick(rand, EMOTIONS) },
      { label: 'Twist', value: pick(rand, TWISTS) },
    ];
    return { kind, seed, faces, text: faces.map((f) => `${f.label}: ${f.value}`).join(' · ') };
  }
  if (kind === 'complication') return { kind, seed, text: pick(rand, COMPLICATIONS) };
  return { kind, seed, text: pick(rand, PROMPTS) };
}
