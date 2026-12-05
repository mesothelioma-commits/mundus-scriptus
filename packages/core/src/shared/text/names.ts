/**
 * Finding codex names in prose. Shared by the editor (live underlines) and the server
 * (the "appears in" index), so both always agree on what counts as a mention.
 */

export interface NameSource {
  id: string;
  name: string;
  aliases: string[];
}

export interface NameMatch {
  start: number;
  end: number;
  entryId: string;
  text: string;
}

export interface NameMatcher {
  find(text: string): NameMatch[];
  readonly size: number;
}

const MIN_LENGTH = 2;

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build a matcher for every name and alias. Matching is case-sensitive (names are proper
 * nouns, so "Rose" the character doesn't match "rose" the flower), whole-word only, and
 * prefers the longest name when names overlap ("Caer Linnet" over "Caer").
 */
export function createNameMatcher(sources: NameSource[]): NameMatcher {
  const owner = new Map<string, string>();
  for (const s of sources) {
    for (const raw of [s.name, ...s.aliases]) {
      const name = raw.trim().replace(/\s+/g, ' ');
      if (name.length < MIN_LENGTH || owner.has(name)) continue;
      owner.set(name, s.id);
    }
  }
  if (owner.size === 0) return { find: () => [], size: 0 };

  // Longest first, so the regex alternation prefers longer names.
  const names = [...owner.keys()].sort((a, b) => b.length - a.length);
  const pattern = names.map((n) => escapeRegExp(n).replace(/ /g, '\\s+')).join('|');
  const re = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${pattern})(?![\\p{L}\\p{N}_])`, 'gu');

  return {
    size: owner.size,
    find(text: string) {
      const out: NameMatch[] = [];
      for (const m of text.matchAll(re)) {
        const matched = m[0];
        const id = owner.get(matched.replace(/\s+/g, ' '));
        if (id)
          out.push({ start: m.index!, end: m.index! + matched.length, entryId: id, text: matched });
      }
      return out;
    },
  };
}

/** Entry ids linked in a TipTap document (entityLink nodes), with counts. */
export function linkedEntryCounts(doc: unknown): Record<string, number> {
  const counts: Record<string, number> = {};
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const n = node as { type?: string; attrs?: { id?: unknown }; content?: unknown[] };
    if (n.type === 'entityLink' && typeof n.attrs?.id === 'string') {
      counts[n.attrs.id] = (counts[n.attrs.id] ?? 0) + 1;
    }
    if (Array.isArray(n.content)) n.content.forEach(walk);
  };
  walk(doc);
  return counts;
}

/**
 * Everything a scene mentions: linked entries plus names found in its plain text. The text
 * of a link is part of the plain text too, so linked names are not counted twice: a link
 * counts once, and only names beyond the linked ones add to the count.
 */
export function sceneMentions(
  doc: unknown,
  text: string,
  matcher: NameMatcher,
): Record<string, number> {
  const linked = linkedEntryCounts(doc);
  const found: Record<string, number> = {};
  for (const m of matcher.find(text)) found[m.entryId] = (found[m.entryId] ?? 0) + 1;
  const out: Record<string, number> = { ...found };
  for (const [id, n] of Object.entries(linked)) out[id] = Math.max(n, found[id] ?? 0);
  return out;
}
