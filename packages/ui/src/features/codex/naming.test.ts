import { describe, expect, it } from 'vitest';
import { keyFromLabel, slugFromLabel } from './naming';
import { templateInput } from '@wb/core/shared';

describe('template naming', () => {
  it('makes valid, unique field keys from labels', () => {
    expect(keyFromLabel('Seat of power', [])).toBe('seatOfPower');
    expect(keyFromLabel('Seat of power', ['seatOfPower'])).toBe('seatOfPower2');
    expect(keyFromLabel('2nd moon', [])).toBe('field2ndMoon');
    expect(keyFromLabel('Déesse', [])).toBe('deesse');
    expect(keyFromLabel('!!!', [])).toBe('field');
  });

  it('makes type names the server accepts', () => {
    for (const label of ['Spell', 'Star Ship', '42 Things', 'Ünïcode', '']) {
      const type = slugFromLabel(label);
      expect(templateInput.shape.type.safeParse(type).success, `${label} -> ${type}`).toBe(true);
    }
  });
});
