/** WCAG 2.x contrast between two hex colors (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Pairs of tokens that must stay readable, with the WCAG AA minimum for each. */
export const CONTRAST_CHECKS: { fg: string; bg: string; label: string; min: number }[] = [
  { fg: 'ink', bg: 'surface', label: 'Text on pages', min: 4.5 },
  { fg: 'ink', bg: 'bg', label: 'Text on background', min: 4.5 },
  { fg: 'muted', bg: 'surface', label: 'Secondary text on pages', min: 4.5 },
  { fg: 'muted', bg: 'panel', label: 'Secondary text on sidebars', min: 4.5 },
  { fg: 'on-accent', bg: 'accent', label: 'Button text', min: 4.5 },
  { fg: 'accent', bg: 'surface', label: 'Links on pages', min: 4.5 },
  { fg: 'line-strong', bg: 'surface', label: 'Field outlines', min: 3 },
];

export function contrastProblems(tokens: Record<string, string>) {
  return CONTRAST_CHECKS.map((c) => ({
    ...c,
    ratio: contrastRatio(tokens[c.fg]!, tokens[c.bg]!),
  })).filter((c) => c.ratio < c.min);
}
