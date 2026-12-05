import { describe, expect, it } from 'vitest';
import {
  NO_HIGHLIGHT_CHANGES,
  underlines,
  withEntryUnderline,
  withTypeHighlight,
} from './highlights.js';

describe('name highlights', () => {
  it('underlines everything by default', () => {
    expect(underlines(NO_HIGHLIGHT_CHANGES, 'e1', 'character')).toBe(true);
  });

  it('switches single entries off and back on', () => {
    const off = withEntryUnderline(NO_HIGHLIGHT_CHANGES, 'e1', false);
    expect(underlines(off, 'e1', 'character')).toBe(false);
    expect(underlines(off, 'e2', 'character')).toBe(true);
    expect(withEntryUnderline(off, 'e1', false).offEntries).toEqual(['e1']);
    expect(withEntryUnderline(off, 'e1', true).offEntries).toEqual([]);
  });

  it('switches whole types off and keeps colors', () => {
    let h = withTypeHighlight(NO_HIGHLIGHT_CHANGES, 'place', { off: true });
    expect(underlines(h, 'e1', 'place')).toBe(false);
    expect(underlines(h, 'e1', 'character')).toBe(true);
    h = withTypeHighlight(h, 'place', { color: '#336699' });
    expect(h.types.place).toEqual({ off: true, color: '#336699' });
    h = withTypeHighlight(h, 'place', { off: false, color: undefined });
    expect(h.types).toEqual({});
  });
});
