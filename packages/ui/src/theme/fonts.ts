/** Fonts bundled with the app (no network). Users can also pick any installed system font. */
export interface FontChoice {
  label: string;
  stack: string;
  kind: 'serif' | 'sans';
  note?: string;
}

export const BUNDLED_FONTS: FontChoice[] = [
  {
    label: 'Literata',
    stack: "'Literata Variable', Georgia, serif",
    kind: 'serif',
    note: 'Made for long reading',
  },
  {
    label: 'EB Garamond',
    stack: "'EB Garamond Variable', Garamond, serif",
    kind: 'serif',
    note: 'Classic book face',
  },
  { label: 'Source Serif 4', stack: "'Source Serif 4 Variable', Georgia, serif", kind: 'serif' },
  {
    label: 'Schibsted Grotesk',
    stack: "'Schibsted Grotesk Variable', system-ui, sans-serif",
    kind: 'sans',
  },
  { label: 'Inter', stack: "'Inter Variable', system-ui, sans-serif", kind: 'sans' },
  {
    label: 'IBM Plex Sans',
    stack: "'IBM Plex Sans Variable', system-ui, sans-serif",
    kind: 'sans',
  },
  {
    label: 'Atkinson Hyperlegible',
    stack: "'Atkinson Hyperlegible Next Variable', system-ui, sans-serif",
    kind: 'sans',
    note: 'Designed for low vision',
  },
];

/** Turn a system font family name into a safe CSS stack. */
export function systemFontStack(family: string): string {
  const clean = family.replace(/['";{}<>\\]/g, '').trim();
  return `'${clean}', system-ui, sans-serif`;
}

/** The family name a stack starts with, for display. */
export function fontLabel(stack: string): string {
  const bundled = BUNDLED_FONTS.find((f) => f.stack === stack);
  if (bundled) return bundled.label;
  return stack
    .split(',')[0]!
    .replace(/['"]/g, '')
    .replace(/ Variable$/, '')
    .trim();
}

interface LocalFontData {
  family: string;
}

/** Installed fonts, where the platform allows listing them (Chromium/Electron). */
export async function listSystemFonts(): Promise<string[]> {
  const query = (window as unknown as { queryLocalFonts?: () => Promise<LocalFontData[]> })
    .queryLocalFonts;
  if (!query) return [];
  try {
    const fonts = await query();
    return [...new Set(fonts.map((f) => f.family))].sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}
