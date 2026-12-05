import { describe, expect, it } from 'vitest';
import { clampWidth } from './ResizeHandle';

describe('clampWidth', () => {
  it('keeps widths within the limits', () => {
    expect(clampWidth(300, 192, 480)).toBe(300);
    expect(clampWidth(100, 192, 480)).toBe(192);
    expect(clampWidth(900, 192, 480)).toBe(480);
    expect(clampWidth(250.6, 192, 480)).toBe(251);
  });

  it('leaves room for the writing area', () => {
    expect(clampWidth(450, 192, 480, 400)).toBe(400);
    // With no room at all the bar can still shrink below its minimum, never grow.
    expect(clampWidth(300, 192, 480, 150)).toBe(150);
  });
});
