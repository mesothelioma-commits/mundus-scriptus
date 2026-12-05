import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Every visual value must come from theme tokens so users can change it. Tailwind's default
 * palette, fonts and radii are disabled, so classes like `bg-red-500` silently do nothing;
 * this test catches them, along with raw color values in components.
 */

const SRC = fileURLToPath(new URL('..', import.meta.url));

/** Files allowed to use literal colors, with the reason. */
const ALLOWED: Record<string, string> = {
  'features/export/PrintPage.tsx': 'print output is always black on white',
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(tsx|ts)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

const PALETTE =
  '(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)';
const RULES: { name: string; re: RegExp }[] = [
  {
    name: 'Tailwind default palette color',
    re: new RegExp(
      `\\b(bg|text|border|ring|outline|fill|stroke|from|to|via|shadow|decoration|accent|caret)-${PALETTE}(-\\d{2,3})?\\b`,
    ),
  },
  { name: 'Tailwind default font family', re: /\bfont-(sans|serif|mono)\b/ },
  { name: 'Tailwind default radius', re: /\brounded-(sm|md|lg|xl|2xl|3xl)\b/ },
  { name: 'Hex color literal', re: /['"`(:\s]#[0-9a-fA-F]{3,8}\b/ },
  { name: 'rgb()/hsl() color literal', re: /\b(rgba?|hsla?)\(\s*\d/ },
];

describe('no hard-coded styles', () => {
  const all = files(SRC).map((f) => ({
    file: relative(SRC, f).replace(/\\/g, '/'),
    text: readFileSync(f, 'utf8'),
  }));

  it('finds the source files', () => {
    expect(all.length).toBeGreaterThan(30);
  });

  for (const rule of RULES) {
    it(`uses no ${rule.name}`, () => {
      const hits = all
        .filter((f) => !ALLOWED[f.file])
        .flatMap((f) =>
          f.text
            .split('\n')
            .map((line, i) => ({ line, i }))
            .filter(
              ({ line }) =>
                rule.re.test(line) && !line.trim().startsWith('//') && !line.trim().startsWith('*'),
            )
            .map(({ line, i }) => `${f.file}:${i + 1}  ${line.trim()}`),
        );
      expect(hits).toEqual([]);
    });
  }
});
