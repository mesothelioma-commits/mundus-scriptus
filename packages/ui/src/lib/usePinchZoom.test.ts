import { describe, expect, it } from 'vitest';
import { distance, midpoint, pinchFactor } from './usePinchZoom';

describe('pinch zoom', () => {
  it('measures the fingers', () => {
    const a = { clientX: 0, clientY: 0 };
    const b = { clientX: 30, clientY: 40 };
    expect(distance(a, b)).toBe(50);
    expect(midpoint(a, b)).toEqual({ x: 15, y: 20 });
  });

  it('zooms by how far the fingers moved apart, ignoring jitter', () => {
    expect(pinchFactor(100, 150)).toBe(1.5);
    expect(pinchFactor(100, 50)).toBe(0.5);
    expect(pinchFactor(100, 102)).toBeNull();
    expect(pinchFactor(0, 100)).toBeNull();
  });
});
