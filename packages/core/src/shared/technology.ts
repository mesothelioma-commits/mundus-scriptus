import { z } from 'zod';
import type { Entry, EntryTemplate, FieldDef, Genre } from './types.js';

/**
 * Technology. Technologies are codex entries (the science-fiction pack already has the type;
 * other worlds get it on first use). Prerequisites, era and discovery date live in fields;
 * the world's ordered list of eras lives in the world's key-value store.
 */

export const TECHNOLOGY = 'technology';

export const TECH_CATEGORIES = [
  'Agriculture',
  'Construction',
  'Materials',
  'Energy',
  'Transport',
  'Communication',
  'Computing',
  'Medicine',
  'Weapons',
  'Defense',
  'Manufacturing',
  'Arcane',
  'Other',
];

export const TECH_STATUS = [
  'Theoretical',
  'Prototype',
  'Rare',
  'Common',
  'Obsolete',
  'Lost',
] as const;

/** Fields the tool adds to the technology type (kept alongside any the world already has). */
export const TECH_FIELDS: FieldDef[] = [
  { key: 'category', label: 'Category', kind: 'select', options: TECH_CATEGORIES },
  { key: 'status', label: 'How widespread', kind: 'select', options: [...TECH_STATUS] },
  { key: 'inventors', label: 'Invented by', kind: 'entries' },
  {
    key: 'heldBy',
    label: 'Who has it',
    kind: 'entries',
    help: 'Peoples, factions, governments or places that use it.',
  },
  { key: 'principle', label: 'How it works', kind: 'longtext' },
  { key: 'limits', label: 'Limits and costs', kind: 'longtext' },
  { key: 'impact', label: 'Impact on society', kind: 'longtext' },
];

export const TECH_TEMPLATE: Omit<EntryTemplate, 'position' | 'builtIn'> = {
  type: TECHNOLOGY,
  label: 'Technology',
  plural: 'Technologies',
  shape: 'hexagon',
  nestable: true,
  fields: TECH_FIELDS,
};

export const eraSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1).max(60),
  description: z.string().max(500).default(''),
});
export const techSettingsSchema = z.object({ eras: z.array(eraSchema).default([]) });
export type Era = z.infer<typeof eraSchema>;
export type TechSettings = z.infer<typeof techSettingsSchema>;

const ERAS: Record<Genre, string[]> = {
  fantasy: ['Stone Age', 'Bronze Age', 'Iron Age', 'Classical', 'Medieval', 'Renaissance'],
  blank: ['Ancient', 'Classical', 'Medieval', 'Early modern', 'Industrial'],
  modern: ['Pre-industrial', 'Industrial', 'Electric', 'Atomic', 'Digital', 'Near future'],
  scifi: ['Pre-spaceflight', 'Early spaceflight', 'Interplanetary', 'Interstellar', 'Galactic'],
};

export function defaultEras(genre: Genre): Era[] {
  return ERAS[genre].map((name, i) => ({ id: `era-${i + 1}`, name, description: '' }));
}

export interface TechData {
  eraId: string | null;
  prerequisites: string[];
  discovered: number | null;
  status: string | null;
  heldBy: string[];
}

export function techData(e: Entry): TechData {
  const f = e.fields;
  const list = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  return {
    eraId: typeof f.era === 'string' ? f.era : null,
    prerequisites: list(f.prerequisites).filter((p) => p !== e.id),
    discovered:
      typeof f.discovered === 'number' && Number.isFinite(f.discovered) ? f.discovered : null,
    status: typeof f.status === 'string' ? f.status : null,
    heldBy: list(f.heldBy),
  };
}

/**
 * Depth in the tree: 0 for technologies without prerequisites, otherwise one more than the
 * deepest prerequisite. Loops are cut so a cycle can't hang the layout.
 */
export function techDepths(techs: Entry[]): Map<string, number> {
  const byId = new Map(techs.map((t) => [t.id, t]));
  const depth = new Map<string, number>();
  const visiting = new Set<string>();
  const visit = (id: string): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const t = byId.get(id);
    const prereqs = t ? techData(t).prerequisites.filter((p) => byId.has(p)) : [];
    const d = prereqs.length ? Math.max(...prereqs.map(visit)) + 1 : 0;
    visiting.delete(id);
    depth.set(id, d);
    return d;
  };
  for (const t of techs) visit(t.id);
  return depth;
}

/** Each prerequisite loop, as a list of technology ids (found once, from its first member). */
export function techCycles(techs: Entry[]): string[][] {
  const byId = new Map(techs.map((t) => [t.id, t]));
  const cycles: string[][] = [];
  const seen = new Set<string>();
  const state = new Map<string, 'open' | 'done'>();
  const stack: string[] = [];
  const visit = (id: string) => {
    state.set(id, 'open');
    stack.push(id);
    for (const p of techData(byId.get(id)!).prerequisites) {
      if (!byId.has(p)) continue;
      if (state.get(p) === 'open') {
        const cycle = stack.slice(stack.indexOf(p));
        const key = [...cycle].sort().join('|');
        if (!seen.has(key)) {
          seen.add(key);
          cycles.push(cycle);
        }
      } else if (!state.has(p)) visit(p);
    }
    stack.pop();
    state.set(id, 'done');
  };
  for (const t of techs) if (!state.has(t.id)) visit(t.id);
  return cycles;
}

export interface TechIssue {
  id: string;
  message: string;
  entryId?: string;
}

/** Anachronisms and contradictions in the tree. */
export function techIssues(
  techs: Entry[],
  eras: Era[],
  names: (id: string) => string,
  formatYear: (day: number) => string = String,
): TechIssue[] {
  const issues: TechIssue[] = [];
  const byId = new Map(techs.map((t) => [t.id, t]));
  const eraIndex = (id: string | null) => (id ? eras.findIndex((e) => e.id === id) : -1);

  for (const cycle of techCycles(techs)) {
    issues.push({
      id: `cycle-${cycle.join('-')}`,
      message: `These depend on each other in a loop: ${cycle.map(names).join(' → ')} → ${names(cycle[0]!)}.`,
      entryId: cycle[0],
    });
  }

  for (const t of techs) {
    const d = techData(t);
    for (const pid of d.prerequisites) {
      const p = byId.get(pid);
      if (!p) continue;
      const pd = techData(p);
      if (d.discovered !== null && pd.discovered !== null && d.discovered < pd.discovered) {
        issues.push({
          id: `early-${t.id}-${pid}`,
          message: `${t.name} was discovered (${formatYear(d.discovered)}) before ${p.name} (${formatYear(pd.discovered)}), which it needs.`,
          entryId: t.id,
        });
      }
      const ei = eraIndex(d.eraId);
      const pi = eraIndex(pd.eraId);
      if (ei >= 0 && pi >= 0 && ei < pi) {
        issues.push({
          id: `era-${t.id}-${pid}`,
          message: `${t.name} belongs to an earlier era than ${p.name}, which it needs.`,
          entryId: t.id,
        });
      }
      if ((d.status === 'Common' || d.status === 'Rare') && pd.status === 'Lost') {
        issues.push({
          id: `lost-${t.id}-${pid}`,
          message: `${t.name} is still ${d.status.toLowerCase()}, but ${p.name}, which it needs, is lost.`,
          entryId: t.id,
        });
      }
    }
    // Holders should have the prerequisites too.
    for (const holder of d.heldBy) {
      const missing = d.prerequisites.filter(
        (pid) => byId.has(pid) && !techData(byId.get(pid)!).heldBy.includes(holder),
      );
      if (missing.length) {
        issues.push({
          id: `holder-${t.id}-${holder}`,
          message: `${names(holder)} has ${t.name} but not ${missing.map(names).join(' or ')}.`,
          entryId: t.id,
        });
      }
    }
  }
  return issues;
}

// Starter trees

/** [name, category, era index, prerequisite names]. */
type StarterTech = [string, string, number, string[]];

const STARTERS: Record<Genre, StarterTech[]> = {
  fantasy: [
    ['Farming', 'Agriculture', 0, []],
    ['Bronze working', 'Materials', 1, []],
    ['Writing', 'Communication', 1, []],
    ['Iron working', 'Materials', 2, ['Bronze working']],
    ['Sailing', 'Transport', 1, []],
    ['Steel', 'Materials', 4, ['Iron working']],
    ['Navigation', 'Transport', 3, ['Sailing', 'Writing']],
    ['Crossbow', 'Weapons', 4, ['Iron working']],
    ['Printing press', 'Communication', 5, ['Writing', 'Steel']],
  ],
  blank: [
    ['Farming', 'Agriculture', 0, []],
    ['Writing', 'Communication', 0, []],
    ['Metalworking', 'Materials', 1, []],
    ['Printing', 'Communication', 3, ['Writing', 'Metalworking']],
    ['Steam power', 'Energy', 4, ['Metalworking']],
  ],
  modern: [
    ['Steam engine', 'Energy', 1, []],
    ['Electricity', 'Energy', 2, ['Steam engine']],
    ['Radio', 'Communication', 2, ['Electricity']],
    ['Nuclear fission', 'Energy', 3, ['Electricity']],
    ['Computers', 'Computing', 4, ['Electricity']],
    ['Internet', 'Communication', 4, ['Computers', 'Radio']],
    ['Artificial intelligence', 'Computing', 5, ['Computers']],
  ],
  scifi: [
    ['Chemical rockets', 'Transport', 0, []],
    ['Fusion power', 'Energy', 1, []],
    ['Ion drive', 'Transport', 2, ['Fusion power']],
    ['Closed-loop life support', 'Medicine', 1, []],
    ['Orbital habitats', 'Construction', 2, ['Closed-loop life support', 'Chemical rockets']],
    ['Artificial gravity', 'Construction', 3, ['Fusion power']],
    ['Jump drive', 'Transport', 3, ['Ion drive', 'Artificial gravity']],
  ],
};

export function techStarter(genre: Genre): StarterTech[] {
  return STARTERS[genre];
}
