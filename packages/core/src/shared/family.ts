import type { Entry } from './types.js';

/**
 * Family trees. Each person keeps their own parents, and their partners (kept on both sides);
 * children, siblings and the shape of the tree are worked out from those. Everything lives in
 * the entry's `family` field, so it travels with the codex.
 */

export const PARENT_KINDS = ['Birth', 'Adoptive', 'Step', 'Foster', 'Guardian'] as const;
export type ParentKind = (typeof PARENT_KINDS)[number];

export const PARTNER_KINDS = [
  'Married',
  'Partners',
  'Betrothed',
  'Lovers',
  'Separated',
  'Divorced',
  'Widowed',
] as const;
export type PartnerKind = (typeof PARTNER_KINDS)[number];

export interface ParentLink {
  entryId: string;
  kind: ParentKind;
}
export interface PartnerLink {
  entryId: string;
  kind: PartnerKind;
  note: string;
}
export interface Family {
  parents: ParentLink[];
  partners: PartnerLink[];
}

/** Partnerships that have ended draw as a broken line. */
export const ENDED: PartnerKind[] = ['Separated', 'Divorced', 'Widowed'];

/** The entry types that can be part of a family tree. */
export const FAMILY_TYPES = ['character', 'deity', 'creature'];

export function familyOf(e: Entry): Family {
  const raw = (e.fields.family ?? {}) as Record<string, unknown>;
  const list = (v: unknown) =>
    Array.isArray(v)
      ? v.filter(
          (x): x is Record<string, unknown> =>
            !!x &&
            typeof x === 'object' &&
            typeof (x as { entryId?: unknown }).entryId === 'string',
        )
      : [];
  return {
    parents: list(raw.parents).map((p) => ({
      entryId: p.entryId as string,
      kind: PARENT_KINDS.includes(p.kind as ParentKind) ? (p.kind as ParentKind) : 'Birth',
    })),
    partners: list(raw.partners).map((p) => ({
      entryId: p.entryId as string,
      kind: PARTNER_KINDS.includes(p.kind as PartnerKind) ? (p.kind as PartnerKind) : 'Married',
      note: typeof p.note === 'string' ? p.note : '',
    })),
  };
}

export const hasFamily = (e: Entry) => {
  const f = familyOf(e);
  return f.parents.length > 0 || f.partners.length > 0;
};

/** The family graph over a set of entries, ignoring links to entries that no longer exist. */
export class FamilyGraph {
  readonly byId: Map<string, Entry>;
  readonly parents = new Map<string, ParentLink[]>();
  readonly children = new Map<string, { entryId: string; kind: ParentKind }[]>();
  readonly partners = new Map<string, PartnerLink[]>();

  constructor(all: Entry[]) {
    this.byId = new Map(all.map((e) => [e.id, e]));
    const push = <T>(m: Map<string, T[]>, k: string, v: T) => m.set(k, [...(m.get(k) ?? []), v]);
    for (const e of all) {
      const f = familyOf(e);
      for (const p of f.parents) {
        if (!this.byId.has(p.entryId) || p.entryId === e.id) continue;
        push(this.parents, e.id, p);
        push(this.children, p.entryId, { entryId: e.id, kind: p.kind });
      }
      for (const p of f.partners) {
        if (!this.byId.has(p.entryId) || p.entryId === e.id) continue;
        if (!(this.partners.get(e.id) ?? []).some((x) => x.entryId === p.entryId))
          push(this.partners, e.id, p);
        // Partners are kept on both sides; mend a one-sided link when reading.
        if (!(this.partners.get(p.entryId) ?? []).some((x) => x.entryId === e.id))
          push(this.partners, p.entryId, { ...p, entryId: e.id });
      }
    }
  }

  parentsOf = (id: string) => this.parents.get(id) ?? [];
  childrenOf = (id: string) => this.children.get(id) ?? [];
  partnersOf = (id: string) => this.partners.get(id) ?? [];

  /** Brothers and sisters: anyone sharing a parent. Half when they share only one of two. */
  siblingsOf(id: string): { entryId: string; half: boolean }[] {
    const mine = new Set(this.parentsOf(id).map((p) => p.entryId));
    const out = new Map<string, boolean>();
    for (const p of mine)
      for (const c of this.childrenOf(p)) {
        if (c.entryId === id) continue;
        const theirs = new Set(this.parentsOf(c.entryId).map((x) => x.entryId));
        const shared = [...mine].filter((x) => theirs.has(x)).length;
        out.set(c.entryId, shared < Math.max(mine.size, theirs.size));
      }
    return [...out].map(([entryId, half]) => ({ entryId, half }));
  }

  /** Everyone connected to `id` by blood or partnership. */
  familyOf(id: string): string[] {
    const seen = new Set<string>([id]);
    const queue = [id];
    while (queue.length) {
      const cur = queue.shift()!;
      const next = [
        ...this.parentsOf(cur).map((p) => p.entryId),
        ...this.childrenOf(cur).map((c) => c.entryId),
        ...this.partnersOf(cur).map((p) => p.entryId),
      ];
      for (const n of next)
        if (!seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
    }
    return [...seen];
  }

  /** Separate families: groups of people linked to each other, largest first. */
  groups(): { id: string; name: string; people: string[] }[] {
    const linked = [...this.byId.keys()].filter(
      (id) => this.parentsOf(id).length || this.childrenOf(id).length || this.partnersOf(id).length,
    );
    const seen = new Set<string>();
    const out: { id: string; name: string; people: string[] }[] = [];
    for (const id of linked) {
      if (seen.has(id)) continue;
      const people = this.familyOf(id);
      people.forEach((p) => seen.add(p));
      out.push({ id: people[0]!, name: this.familyName(people), people });
    }
    return out.sort((a, b) => b.people.length - a.people.length || a.name.localeCompare(b.name));
  }

  /** "The Quill family": the surname most of them share, or the eldest generation's name. */
  familyName(people: string[]): string {
    const counts = new Map<string, number>();
    for (const id of people) {
      const words = (this.byId.get(id)?.name ?? '').trim().split(/\s+/);
      if (words.length < 2) continue;
      const last = words.at(-1)!;
      counts.set(last, (counts.get(last) ?? 0) + 1);
    }
    const best = [...counts].sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= 2) return `The ${best[0]} family`;
    const root = people.find((p) => this.parentsOf(p).length === 0) ?? people[0]!;
    return `Family of ${this.byId.get(root)?.name ?? 'Unknown'}`;
  }
}

export interface TreeNode {
  id: string;
  gen: number;
  x: number;
  y: number;
}
export interface TreeUnion {
  id: string;
  parents: string[];
  children: string[];
  /** For two parents: whether their partnership has ended (drawn as a broken line). */
  ended: boolean;
  /** Whether the parents are recorded as partners (or simply share a child). */
  partnered: boolean;
}
export interface TreeLayout {
  nodes: TreeNode[];
  unions: TreeUnion[];
  /** Partners with no children together: just a line between them. */
  couples: { a: string; b: string; ended: boolean }[];
  width: number;
  height: number;
}

export interface LayoutSize {
  cardW: number;
  cardH: number;
  gapX: number;
  rowH: number;
}

export const TREE_SIZE: LayoutSize = { cardW: 176, cardH: 64, gapX: 28, rowH: 148 };

/**
 * Lay out one family as generations, top to bottom: partners side by side, children centred
 * under their parents as far as space allows.
 */
export function layoutFamily(
  graph: FamilyGraph,
  people: string[],
  size: LayoutSize = TREE_SIZE,
): TreeLayout {
  const inSet = new Set(people);
  const parents = (id: string) =>
    graph
      .parentsOf(id)
      .map((p) => p.entryId)
      .filter((p) => inSet.has(p));
  const children = (id: string) =>
    graph
      .childrenOf(id)
      .map((c) => c.entryId)
      .filter((c) => inSet.has(c));
  const partners = (id: string) =>
    graph
      .partnersOf(id)
      .map((p) => p.entryId)
      .filter((p) => inSet.has(p));

  // Generations: children below their parents, partners level, and people who married in
  // (no parents of their own here) placed just above their children.
  const gen = new Map(people.map((p) => [p, 0]));
  for (let pass = 0, changed = true; changed && pass < people.length * 4 + 4; pass++) {
    changed = false;
    const raise = (id: string, g: number) => {
      if (g > gen.get(id)!) {
        gen.set(id, g);
        changed = true;
      }
    };
    for (const id of people) for (const c of children(id)) raise(c, gen.get(id)! + 1);
    for (const id of people) for (const p of partners(id)) raise(p, gen.get(id)!);
    for (const id of people) {
      if (parents(id).length) continue;
      const kids = children(id);
      if (kids.length) raise(id, Math.min(...kids.map((k) => gen.get(k)!)) - 1);
    }
  }
  const minGen = Math.min(...gen.values());
  for (const [k, v] of gen) gen.set(k, v - minGen);
  const rows: string[][] = [];
  for (const id of people) (rows[gen.get(id)!] ??= []).push(id);
  for (let i = 0; i < rows.length; i++) rows[i] ??= [];

  // Order within rows: by where parents (going down) or children (going up) sit, keeping
  // partners next to each other.
  const order = new Map<string, number>();
  const setOrder = (row: string[]) => row.forEach((id, i) => order.set(id, i));
  const keep = (row: string[], key: (id: string) => number | null) => {
    const k = new Map(row.map((id, i) => [id, key(id) ?? i]));
    const sorted = [...row].sort((a, b) => k.get(a)! - k.get(b)!);
    const placed = new Set<string>();
    const out: string[] = [];
    const place = (id: string) => {
      if (placed.has(id)) return;
      placed.add(id);
      out.push(id);
      for (const p of partners(id)) if (gen.get(p) === gen.get(id) && !placed.has(p)) place(p);
    };
    sorted.forEach(place);
    return out;
  };
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  rows[0] = keep(rows[0]!, () => null);
  setOrder(rows[0]);
  for (let sweep = 0; sweep < 3; sweep++) {
    for (let g = 1; g < rows.length; g++) {
      rows[g] = keep(rows[g]!, (id) => mean(parents(id).map((p) => order.get(p)!)));
      setOrder(rows[g]!);
    }
    for (let g = rows.length - 2; g >= 0; g--) {
      rows[g] = keep(rows[g]!, (id) => mean(children(id).map((c) => order.get(c)!)));
      setOrder(rows[g]!);
    }
  }

  // Positions: each card wants to sit under its parents (or above its children); then cards
  // are pushed apart so none overlap.
  const step = size.cardW + size.gapX;
  const x = new Map<string, number>();
  const settle = (row: string[], want: (id: string) => number | null) => {
    let prev = -Infinity;
    const placed = row.map((id, i) => {
      const w = want(id) ?? x.get(id) ?? i * step;
      const at = Math.max(w, prev + step);
      prev = at;
      return [id, at] as const;
    });
    // Pull the row back left by half its overshoot, so it stays centred on what it wanted.
    const over =
      placed.reduce((s, [id, at]) => s + (at - (want(id) ?? at)), 0) / (placed.length || 1);
    let last = -Infinity;
    for (const [id, at] of placed) {
      const shifted = Math.max(at - over / 2, last + step);
      x.set(id, shifted);
      last = shifted;
    }
  };
  rows.forEach((row) => row.forEach((id, i) => x.set(id, i * step)));
  const coupleCentre = (ids: string[]) => {
    const xs = ids.map((p) => x.get(p)!);
    return xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : null;
  };
  for (let pass = 0; pass < 3; pass++) {
    for (let g = 1; g < rows.length; g++) {
      const row = rows[g]!;
      // Siblings share their parents' centre: spread them evenly around it.
      settle(row, (id) => {
        const ps = parents(id);
        if (!ps.length) return null;
        const sibs = row.filter((s) => parents(s).join() === ps.join());
        const centre = coupleCentre(ps)!;
        return centre + (sibs.indexOf(id) - (sibs.length - 1) / 2) * step;
      });
    }
    for (let g = rows.length - 2; g >= 0; g--)
      settle(rows[g]!, (id) => {
        if (parents(id).length) return null;
        const kids = children(id);
        if (!kids.length) return null;
        const c = coupleCentre(kids)!;
        const ps = partners(id).filter((p) => gen.get(p) === g);
        if (!ps.length) return c;
        // Partners straddle their children's centre.
        const left = rows[g]!.indexOf(id) < rows[g]!.indexOf(ps[0]!);
        return c + (left ? -step / 2 : step / 2);
      });
  }

  const minX = Math.min(...x.values());
  const nodes: TreeNode[] = people.map((id) => ({
    id,
    gen: gen.get(id)!,
    x: x.get(id)! - minX,
    y: gen.get(id)! * size.rowH,
  }));

  // Unions: one for each set of parents that share children.
  const unionMap = new Map<string, TreeUnion>();
  for (const id of people) {
    const ps = parents(id).sort();
    if (!ps.length) continue;
    const key = ps.join('+');
    const u =
      unionMap.get(key) ??
      unionMap
        .set(key, {
          id: key,
          parents: ps,
          children: [],
          partnered: ps.length === 2 && partners(ps[0]!).includes(ps[1]!),
          ended:
            ps.length === 2 &&
            graph.partnersOf(ps[0]!).some((p) => p.entryId === ps[1] && ENDED.includes(p.kind)),
        })
        .get(key)!;
    u.children.push(id);
  }
  const unions = [...unionMap.values()];
  const couples: TreeLayout['couples'] = [];
  for (const id of people)
    for (const p of graph.partnersOf(id)) {
      if (!inSet.has(p.entryId) || id > p.entryId) continue;
      if (unionMap.has([id, p.entryId].sort().join('+'))) continue;
      couples.push({ a: id, b: p.entryId, ended: ENDED.includes(p.kind) });
    }
  const width = Math.max(...nodes.map((n) => n.x)) + size.cardW;
  const height = (rows.length - 1) * size.rowH + size.cardH;
  return { nodes, unions, couples, width, height };
}
