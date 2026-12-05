import { z } from 'zod';

/**
 * Every user-adjustable visual setting. Each token maps to the CSS variable `--wb-<key>`.
 * The theme editor builds its controls from this list, and themes are validated against it.
 */

export type TokenKind = 'color' | 'font' | 'length' | 'number';

export interface TokenDef {
  key: string;
  label: string;
  group: TokenGroup;
  kind: TokenKind;
  /** Colors differ per light/dark theme; everything else is shared by default. */
  default: string | { light: string; dark: string };
  /** For lengths and numbers: slider range. */
  unit?: 'rem' | 'em' | 'px';
  min?: number;
  max?: number;
  step?: number;
  help?: string;
}

export type TokenGroup =
  'colors' | 'fonts' | 'sizes' | 'manuscript' | 'spacing' | 'shape' | 'cards' | 'layout';

export const TOKEN_GROUPS: { id: TokenGroup; label: string }[] = [
  { id: 'colors', label: 'Colors' },
  { id: 'fonts', label: 'Fonts' },
  { id: 'sizes', label: 'Text sizes' },
  { id: 'manuscript', label: 'Manuscript' },
  { id: 'spacing', label: 'Spacing' },
  { id: 'shape', label: 'Corners and borders' },
  { id: 'cards', label: 'Title cards' },
  { id: 'layout', label: 'Layout' },
];

const color = (
  key: string,
  label: string,
  light: string,
  dark: string,
  help?: string,
): TokenDef => ({
  key,
  label,
  group: 'colors',
  kind: 'color',
  default: { light, dark },
  help,
});

const len = (
  key: string,
  label: string,
  group: TokenGroup,
  value: number,
  unit: 'rem' | 'em' | 'px',
  min: number,
  max: number,
  step: number,
  help?: string,
): TokenDef => ({
  key,
  label,
  group,
  kind: 'length',
  default: `${value}${unit}`,
  unit,
  min,
  max,
  step,
  help,
});

const num = (
  key: string,
  label: string,
  group: TokenGroup,
  value: number,
  min: number,
  max: number,
  step: number,
  help?: string,
): TokenDef => ({
  key,
  label,
  group,
  kind: 'number',
  default: String(value),
  min,
  max,
  step,
  help,
});

export const TOKENS: TokenDef[] = [
  // Colors
  color('bg', 'Background', '#f0f2ee', '#141a23', 'Behind everything'),
  color('surface', 'Pages and cards', '#fafbf8', '#1b2230'),
  color('raised', 'Popovers', '#ffffff', '#222a3a', 'Hover cards, menus and dialogs'),
  color('panel', 'Sidebars', '#e6e9e3', '#10151d'),
  color('ink', 'Text', '#1d2433', '#e3e1d8'),
  color('muted', 'Secondary text', '#5b6271', '#9aa1ae'),
  color('line', 'Borders', '#d3d8d0', '#2c3545'),
  color('line-strong', 'Strong borders', '#848c82', '#6a7896', 'Field outlines and hovered cards'),
  color('accent', 'Accent', '#2d6d66', '#63b3a6', 'Buttons, links and linked names'),
  color('accent-hover', 'Accent (hover)', '#245a54', '#7cc4b8'),
  color('on-accent', 'Text on accent', '#f7faf8', '#10161c'),
  color(
    'detect',
    'Detected names',
    '#b8912f',
    '#d6b663',
    'Underline for known names that are not linked yet',
  ),
  color('success', 'Success', '#3f7a3a', '#7fb878'),
  color('warning', 'Warning', '#a8701c', '#e0a85a'),
  color('danger', 'Danger', '#a63d40', '#e07a7c'),
  color('focus', 'Keyboard focus', '#2d6d66', '#7cc4b8'),
  color('note-1', 'Note color 1', '#d9a43a', '#e0b65a', 'Sticky notes and plotlines in Brainstorm'),
  color('note-2', 'Note color 2', '#cf6f78', '#e08a92'),
  color('note-3', 'Note color 3', '#6f9e6a', '#8dbb87'),
  color('note-4', 'Note color 4', '#5b8fc7', '#7eaee0'),
  color('note-5', 'Note color 5', '#9a7cc4', '#b49ad8'),
  color('note-6', 'Note color 6', '#b98a64', '#cfa27f'),

  // Fonts
  {
    key: 'font-ui',
    label: 'Interface font',
    group: 'fonts',
    kind: 'font',
    default: "'Schibsted Grotesk Variable', system-ui, sans-serif",
  },
  {
    key: 'font-manuscript',
    label: 'Manuscript font',
    group: 'fonts',
    kind: 'font',
    default: "'Literata Variable', Georgia, serif",
  },
  {
    key: 'font-heading',
    label: 'Heading font',
    group: 'fonts',
    kind: 'font',
    default: "'Literata Variable', Georgia, serif",
  },

  // Sizes
  num('ui-scale', 'Overall size', 'sizes', 1, 0.85, 1.5, 0.05, 'Scales the whole app'),
  len('text-xs', 'Smallest text', 'sizes', 0.75, 'rem', 0.6, 1, 0.0625),
  len('text-sm', 'Small text', 'sizes', 0.8125, 'rem', 0.65, 1.1, 0.0625),
  len('text-base', 'Body text', 'sizes', 0.875, 'rem', 0.75, 1.25, 0.0625),
  len('text-md', 'Titles', 'sizes', 1, 'rem', 0.8, 1.4, 0.0625),
  len('text-lg', 'Heading 4', 'sizes', 1.125, 'rem', 0.9, 1.6, 0.0625),
  len('text-xl', 'Heading 3', 'sizes', 1.3125, 'rem', 1, 2, 0.0625),
  len('text-2xl', 'Heading 2', 'sizes', 1.5, 'rem', 1.1, 2.5, 0.0625),
  len('text-display', 'Heading 1', 'sizes', 2.25, 'rem', 1.5, 3.5, 0.125),
  len('text-hero', 'Title page', 'sizes', 3.75, 'rem', 2, 6, 0.125),
  num('leading-ui', 'Interface line height', 'sizes', 1.45, 1.1, 2, 0.05),
  num('leading-heading', 'Heading line height', 'sizes', 1.15, 1, 1.6, 0.05),

  // Manuscript
  len('ms-size', 'Text size', 'manuscript', 1.1875, 'rem', 0.875, 1.75, 0.0625),
  num('ms-leading', 'Line height', 'manuscript', 1.7, 1.2, 2.4, 0.05),
  len('ms-indent', 'First-line indent', 'manuscript', 1.5, 'em', 0, 4, 0.25),
  len('ms-paragraph-gap', 'Space between paragraphs', 'manuscript', 0, 'em', 0, 2, 0.125),
  len('ms-measure', 'Line width', 'manuscript', 34, 'em', 20, 60, 1, 'About 2 characters per em'),

  // Spacing
  num(
    'density',
    'Density',
    'spacing',
    1,
    0.7,
    1.4,
    0.05,
    'Compact 0.8, comfortable 1, spacious 1.25',
  ),

  // Shape
  len('radius-control', 'Buttons and fields', 'shape', 0.25, 'rem', 0, 1.25, 0.0625),
  len('radius-card', 'Cards', 'shape', 0.625, 'rem', 0, 2, 0.0625),
  len('radius-panel', 'Pages and panels', 'shape', 0.875, 'rem', 0, 2.5, 0.0625),
  len('border-width', 'Border thickness', 'shape', 1, 'px', 0, 3, 1),

  // Cards
  len('card-width', 'Card width', 'cards', 16, 'rem', 10, 28, 0.5),
  len('card-min-height', 'Card height', 'cards', 9.5, 'rem', 5, 20, 0.5),
  len('card-padding', 'Card padding', 'cards', 1, 'rem', 0.5, 2, 0.125),
  len('card-image', 'Card image size', 'cards', 3.25, 'rem', 2, 7, 0.25),

  // Layout
  len('sidebar-width', 'Sidebar width', 'layout', 12.5, 'rem', 10, 20, 0.5),
  len('panel-width', 'Reference panel width', 'layout', 20, 'rem', 14, 34, 0.5),
  len('statusbar-height', 'Status bar height', 'layout', 1.875, 'rem', 1.5, 2.75, 0.125),
];

export const TOKEN_KEYS = new Set(TOKENS.map((t) => t.key));

export type ThemeMode = 'light' | 'dark';
export type ModePreference = ThemeMode | 'system';

export interface Theme {
  id: string;
  name: string;
  mode: ThemeMode;
  builtIn: boolean;
  /** Overrides on top of the defaults for this mode. Missing tokens use the default. */
  tokens: Record<string, string>;
}

export function defaultTokenValue(def: TokenDef, mode: ThemeMode): string {
  return typeof def.default === 'string' ? def.default : def.default[mode];
}

/** Full token map for a theme: defaults for its mode with the theme's overrides applied. */
export function resolveTheme(theme: Theme): Record<string, string> {
  const out: Record<string, string> = {};
  for (const def of TOKENS) {
    const value = theme.tokens[def.key];
    out[def.key] =
      value !== undefined && isValidTokenValue(def, value)
        ? value
        : defaultTokenValue(def, theme.mode);
  }
  return out;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isValidTokenValue(def: TokenDef, value: string): boolean {
  switch (def.kind) {
    case 'color':
      return HEX.test(value);
    case 'font':
      return value.length > 0 && value.length < 300 && !/[;{}<>]/.test(value);
    case 'number': {
      const n = Number(value);
      return Number.isFinite(n) && n >= (def.min ?? -Infinity) && n <= (def.max ?? Infinity);
    }
    case 'length': {
      if (!value.endsWith(def.unit ?? '')) return false;
      const n = Number(value.slice(0, value.length - (def.unit?.length ?? 0)));
      return Number.isFinite(n) && n >= (def.min ?? -Infinity) && n <= (def.max ?? Infinity);
    }
  }
}

export const themeSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(80),
  mode: z.enum(['light', 'dark']),
  builtIn: z.boolean().default(false),
  tokens: z
    .record(z.string(), z.string())
    // Drop unknown or invalid values instead of rejecting the whole theme.
    .transform((tokens) =>
      Object.fromEntries(
        Object.entries(tokens).filter(([k, v]) => {
          const def = TOKENS.find((t) => t.key === k);
          return def !== undefined && isValidTokenValue(def, v);
        }),
      ),
    ),
});
