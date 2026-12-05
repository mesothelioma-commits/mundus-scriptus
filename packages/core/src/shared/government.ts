import type { Entry, EntryTemplate } from './types.js';
import { eventData } from './timeline.js';

/**
 * Governments. A government and its offices are codex entries: offices nest under the
 * government (and under each other, for "reports to"), which forms the chart of who answers
 * to whom. Office holders over time, the line of succession and the laws live in fields.
 */

export const GOVERNMENT = 'government';
export const OFFICE = 'office';

export const GOVERNMENT_SYSTEMS = [
  'Absolute monarchy',
  'Constitutional monarchy',
  'Feudal monarchy',
  'Empire',
  'Republic',
  'Democracy',
  'Theocracy',
  'Oligarchy',
  'Ruling council',
  'Tribal confederation',
  'Magocracy',
  'Corporate state',
  'Military junta',
  'Anarchy',
  'Other',
];

export const SUCCESSION = [
  'Eldest child',
  'Chosen heir',
  'Election',
  'Appointment',
  'Seniority',
  'Trial or combat',
  'Divine sign',
  'Rotation',
  'Other',
];

export const HOW_TAKEN = [
  'Inherited',
  'Elected',
  'Appointed',
  'Seized',
  'Chosen by the gods',
  'Bought',
  'Won in combat',
  'Other',
] as const;

export interface Term {
  id: string;
  holderId: string;
  /** Absolute day numbers (see timeline), or null when unknown / still serving. */
  from: number | null;
  to: number | null;
  how: string;
}

export interface Law {
  id: string;
  title: string;
  text: string;
  enacted: number | null;
  status: 'In force' | 'Repealed' | 'Ignored';
}

export const GOVERNMENT_TEMPLATES: Omit<EntryTemplate, 'position' | 'builtIn'>[] = [
  {
    type: GOVERNMENT,
    label: 'Government',
    plural: 'Governments',
    shape: 'shield',
    nestable: false,
    fields: [
      { key: 'system', label: 'Form of rule', kind: 'select', options: GOVERNMENT_SYSTEMS },
      { key: 'rulesOver', label: 'Rules over', kind: 'entries' },
      { key: 'capital', label: 'Seat of power', kind: 'entry' },
      {
        key: 'legitimacy',
        label: 'Why people obey',
        kind: 'longtext',
        help: 'Divine right, law, tradition, fear, prosperity, the vote…',
      },
      { key: 'succession', label: 'How power passes on', kind: 'select', options: SUCCESSION },
      { key: 'successionNotes', label: 'Succession in detail', kind: 'longtext' },
      { key: 'military', label: 'Armed forces', kind: 'longtext' },
      { key: 'revenue', label: 'Taxes and revenue', kind: 'longtext' },
      {
        key: 'stability',
        label: 'Stability',
        kind: 'select',
        options: ['Unshakeable', 'Stable', 'Strained', 'Fragile', 'Collapsing'],
      },
      { key: 'allies', label: 'Allies', kind: 'entries' },
      { key: 'rivals', label: 'Rivals', kind: 'entries' },
    ],
  },
  {
    type: OFFICE,
    label: 'Office',
    plural: 'Offices',
    shape: 'hexagon',
    nestable: true,
    fields: [
      { key: 'powers', label: 'Powers', kind: 'longtext' },
      { key: 'duties', label: 'Duties', kind: 'longtext' },
      { key: 'chosenBy', label: 'How it is filled', kind: 'select', options: [...HOW_TAKEN] },
      {
        key: 'term',
        label: 'Term',
        kind: 'text',
        help: 'For life, seven years, at the ruler’s pleasure…',
      },
      {
        key: 'seats',
        label: 'Number of seats',
        kind: 'number',
        help: 'For councils and assemblies.',
      },
      { key: 'regalia', label: 'Regalia and symbols', kind: 'text' },
    ],
  },
];

// Reading structured fields

export function termsOf(office: Entry): Term[] {
  const raw = office.fields.holders;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (t): t is Term =>
      !!t && typeof t === 'object' && typeof t.id === 'string' && typeof t.holderId === 'string',
  );
}

export function lawsOf(gov: Entry): Law[] {
  const raw = gov.fields.laws;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (l): l is Law =>
      !!l && typeof l === 'object' && typeof l.id === 'string' && typeof l.title === 'string',
  );
}

export function successionLine(gov: Entry): string[] {
  const raw = gov.fields.successionLine;
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
}

/** Terms sorted oldest first; undated terms keep their order at the end. */
export function sortedTerms(office: Entry): Term[] {
  const terms = termsOf(office);
  return [...terms].sort((a, b) => {
    if (a.from === null && b.from === null) return terms.indexOf(a) - terms.indexOf(b);
    if (a.from === null) return 1;
    if (b.from === null) return -1;
    return a.from - b.from;
  });
}

/** Who holds the office now: the latest term that has not ended. */
export function currentHolder(office: Entry): Term | null {
  const open = sortedTerms(office).filter((t) => t.to === null);
  return open.at(-1) ?? null;
}

/** Death day of each person, from Death events on the timeline. */
export function deathDays(events: Entry[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of events) {
    const d = eventData(e);
    if (d.kind !== 'Death' || d.start === null) continue;
    for (const p of d.participants) if (!out.has(p) || d.start < out.get(p)!) out.set(p, d.start);
  }
  return out;
}

export interface GovernmentDetail {
  government: Entry;
  /** Every office under the government, at any depth. */
  offices: Entry[];
}

export interface GovernmentIssue {
  id: string;
  message: string;
  entryId?: string;
}

/**
 * Gaps and contradictions: a government with no offices, vacant offices, overlapping terms,
 * people serving after they died, and dead heirs left in the line of succession.
 */
export function governmentIssues(
  detail: GovernmentDetail,
  events: Entry[],
  names: (id: string) => string,
): GovernmentIssue[] {
  const issues: GovernmentIssue[] = [];
  const { government, offices } = detail;
  const deaths = deathDays(events);

  if (!offices.length)
    issues.push({
      id: 'no-offices',
      message: `${government.name} has no offices yet: who actually rules?`,
    });
  const top = offices.filter((o) => o.parentId === government.id);
  if (offices.length && top.length && top.every((o) => !currentHolder(o))) {
    issues.push({
      id: 'no-head',
      message: `Nobody currently holds the highest office of ${government.name}.`,
    });
  }

  for (const o of offices) {
    const terms = sortedTerms(o);
    if (!terms.length)
      issues.push({
        id: `vacant-${o.id}`,
        message: `${o.name} has never had a holder.`,
        entryId: o.id,
      });
    const seats = typeof o.fields.seats === 'number' && o.fields.seats > 1 ? o.fields.seats : 1;
    if (seats === 1) {
      for (let i = 1; i < terms.length; i++) {
        const prev = terms[i - 1]!;
        const cur = terms[i]!;
        if (prev.from !== null && cur.from !== null && (prev.to === null || prev.to > cur.from)) {
          issues.push({
            id: `overlap-${o.id}-${cur.id}`,
            message: `${names(prev.holderId)} and ${names(cur.holderId)} both hold ${o.name} at the same time.`,
            entryId: o.id,
          });
        }
      }
    }
    for (const t of terms) {
      const died = deaths.get(t.holderId);
      if (died === undefined) continue;
      if (
        (t.from !== null && t.from > died) ||
        (t.to === null ? false : t.to > died) ||
        (t.to === null && t === currentHolder(o))
      ) {
        issues.push({
          id: `dead-${o.id}-${t.id}`,
          message: `${names(t.holderId)} holds ${o.name} after dying.`,
          entryId: o.id,
        });
      }
    }
  }

  for (const heir of successionLine(government)) {
    if (deaths.has(heir))
      issues.push({
        id: `heir-${heir}`,
        message: `${names(heir)} is still in the line of succession but has died.`,
      });
  }
  return issues;
}

// Starting forms of government

export interface GovernmentArchetype {
  id: string;
  label: string;
  description: string;
  system: string | null;
  succession: string | null;
  /** Offices as [name, parent name or null, how filled]. */
  offices: [string, string | null, string][];
}

export const GOVERNMENT_ARCHETYPES: GovernmentArchetype[] = [
  {
    id: 'blank',
    label: 'Start from nothing',
    description: 'An empty government to build your own way.',
    system: null,
    succession: null,
    offices: [],
  },
  {
    id: 'feudal',
    label: 'Feudal monarchy',
    description:
      'A crowned ruler, great officers of state, and lords who owe service for their land.',
    system: 'Feudal monarchy',
    succession: 'Eldest child',
    offices: [
      ['Monarch', null, 'Inherited'],
      ['Lord Chancellor', 'Monarch', 'Appointed'],
      ['Lord Marshal', 'Monarch', 'Appointed'],
      ['Lord Treasurer', 'Monarch', 'Appointed'],
      ['High Priest', 'Monarch', 'Chosen by the gods'],
      ['Great Lords', 'Monarch', 'Inherited'],
    ],
  },
  {
    id: 'republic',
    label: 'Republic',
    description: 'Elected leaders for fixed terms, a senate, and magistrates who apply the law.',
    system: 'Republic',
    succession: 'Election',
    offices: [
      ['First Consul', null, 'Elected'],
      ['Second Consul', null, 'Elected'],
      ['Senate', null, 'Elected'],
      ['Magistrates', 'Senate', 'Appointed'],
      ['Tribunes', 'Senate', 'Elected'],
    ],
  },
  {
    id: 'theocracy',
    label: 'Theocracy',
    description: 'Rule in the name of the divine, through a priestly hierarchy.',
    system: 'Theocracy',
    succession: 'Divine sign',
    offices: [
      ['High Priest', null, 'Chosen by the gods'],
      ['Council of Elders', 'High Priest', 'Appointed'],
      ['Inquisitor', 'High Priest', 'Appointed'],
      ['Temple Wardens', 'Council of Elders', 'Appointed'],
    ],
  },
  {
    id: 'council',
    label: 'Ruling council',
    description: 'Power shared among a small council of families, guilds or wizards.',
    system: 'Oligarchy',
    succession: 'Seniority',
    offices: [
      ['The Council', null, 'Inherited'],
      ['Speaker of the Council', 'The Council', 'Elected'],
      ['Keeper of the Purse', 'The Council', 'Appointed'],
      ['Captain of the Watch', 'The Council', 'Appointed'],
    ],
  },
  {
    id: 'empire',
    label: 'Empire',
    description: 'An emperor over many peoples, ruling conquered lands through governors.',
    system: 'Empire',
    succession: 'Chosen heir',
    offices: [
      ['Emperor', null, 'Inherited'],
      ['Imperial Chancellor', 'Emperor', 'Appointed'],
      ['Grand General', 'Emperor', 'Appointed'],
      ['Provincial Governors', 'Imperial Chancellor', 'Appointed'],
      ['Imperial Spymaster', 'Emperor', 'Appointed'],
    ],
  },
];
