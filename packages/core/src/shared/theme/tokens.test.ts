import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PRESET_THEMES } from './presets.js';
import {
  TOKENS,
  defaultTokenValue,
  isValidTokenValue,
  resolveTheme,
  type TokenDef,
} from './tokens.js';

const def = (key: string) => TOKENS.find((t) => t.key === key) as TokenDef;

describe('theme tokens', () => {
  it('validates values by kind and range', () => {
    expect(isValidTokenValue(def('bg'), '#abc')).toBe(true);
    expect(isValidTokenValue(def('bg'), 'red')).toBe(false);
    expect(isValidTokenValue(def('radius-card'), '1rem')).toBe(true);
    expect(isValidTokenValue(def('radius-card'), '1px')).toBe(false);
    expect(isValidTokenValue(def('radius-card'), '9rem')).toBe(false);
    expect(isValidTokenValue(def('ui-scale'), '1.2')).toBe(true);
    expect(isValidTokenValue(def('ui-scale'), '3')).toBe(false);
    expect(isValidTokenValue(def('font-ui'), 'Inter; } body { x')).toBe(false);
  });

  it('resolves a theme over the defaults for its mode', () => {
    const resolved = resolveTheme({
      id: 't',
      name: 'T',
      mode: 'dark',
      builtIn: false,
      tokens: { accent: '#ff0000', bg: 'nope' },
    });
    expect(resolved.accent).toBe('#ff0000');
    expect(resolved.bg).toBe(defaultTokenValue(def('bg'), 'dark'));
    expect(Object.keys(resolved)).toHaveLength(TOKENS.length);
  });

  it('ships valid presets for both modes', () => {
    for (const mode of ['light', 'dark'] as const) {
      expect(PRESET_THEMES.filter((t) => t.mode === mode).length).toBeGreaterThanOrEqual(3);
    }
    for (const theme of PRESET_THEMES) {
      for (const [key, value] of Object.entries(theme.tokens)) {
        expect(isValidTokenValue(def(key), value), `${theme.id}.${key}`).toBe(true);
      }
    }
  });

  it('matches the CSS fallbacks in tokens.css', () => {
    const css = readFileSync(
      fileURLToPath(new URL('../../../../ui/src/theme/tokens.css', import.meta.url)),
      'utf8',
    );
    const [lightBlock, darkBlock] = css.split("[data-theme='dark']");
    const read = (block: string, key: string) =>
      block.match(new RegExp(`--wb-${key}:\\s*([^;]+);`))?.[1]?.trim();
    for (const t of TOKENS) {
      if (typeof t.default === 'string') {
        expect(read(css, t.key), t.key).toBe(t.default);
      } else {
        expect(read(lightBlock!, t.key), `${t.key} light`).toBe(t.default.light);
        expect(read(darkBlock!, t.key), `${t.key} dark`).toBe(t.default.dark);
      }
    }
  });
});
