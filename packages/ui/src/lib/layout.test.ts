import { afterEach, describe, expect, it, vi } from 'vitest';
import { readLayout } from './layout';

/** A window whose screen is `width` x `height` CSS px (1rem = 16px), with a fine or coarse pointer. */
function screen(width: number, height: number, opts: { touch?: boolean; fold?: boolean } = {}) {
  const matches = (q: string) => {
    const min = /min-width: ([\d.]+)rem/.exec(q);
    if (min) return width >= Number(min[1]) * 16;
    const maxH = /max-height: ([\d.]+)rem/.exec(q);
    if (maxH) return height <= Number(maxH[1]) * 16;
    if (q.includes('pointer: coarse')) return !!opts.touch;
    if (q.includes('horizontal-viewport-segments: 2')) return !!opts.fold;
    return false;
  };
  vi.stubGlobal('window', {
    innerWidth: width,
    innerHeight: height,
    matchMedia: (q: string) => ({ matches: matches(q) }),
    viewport: opts.fold
      ? {
          segments: [
            { left: 0, right: width / 2 - 6 },
            { left: width / 2 + 6, right: width },
          ],
        }
      : undefined,
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('screen layout', () => {
  it('gives phones the compact layout, upright or as a Fold cover screen', () => {
    screen(360, 800, { touch: true });
    expect(readLayout()).toEqual({ size: 'compact', short: false, touch: true, fold: null });
    screen(280, 653, { touch: true });
    expect(readLayout().size).toBe('compact');
  });

  it('gives a phone on its side the medium layout, marked short', () => {
    screen(800, 360, { touch: true });
    expect(readLayout()).toMatchObject({ size: 'medium', short: true });
  });

  it('gives an opened foldable the medium layout, with its hinge', () => {
    screen(690, 840, { touch: true });
    expect(readLayout()).toMatchObject({ size: 'medium', short: false, fold: null });
    screen(690, 840, { touch: true, fold: true });
    expect(readLayout().fold).toEqual({ start: 339, end: 351 });
  });

  it('keeps the desktop layout on wide windows', () => {
    screen(1440, 900);
    expect(readLayout()).toEqual({ size: 'expanded', short: false, touch: false, fold: null });
  });
});
