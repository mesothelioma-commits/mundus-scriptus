/** Naming helpers for entry types and fields. */

/** Turn a label into a field key: "Seat of power" -> "seatOfPower". */
export function keyFromLabel(label: string, taken: string[]): string {
  const words = label
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let key = words
    .map((w, i) => (i === 0 ? w.toLowerCase() : w[0]!.toUpperCase() + w.slice(1).toLowerCase()))
    .join('');
  key = key.replace(/[^a-zA-Z0-9_]/g, '');
  if (!/^[a-z]/.test(key)) key = `field${key}`;
  let out = key;
  for (let n = 2; taken.includes(out); n++) out = `${key}${n}`;
  return out;
}

export function slugFromLabel(label: string): string {
  const slug = label
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return /^[a-z]/.test(slug) ? slug : `type-${slug || 'new'}`;
}
