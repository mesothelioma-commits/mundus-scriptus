import { describe, expect, it } from 'vitest';
import type { Entry } from './types.js';
import {
  economyIssues,
  economyStarter,
  formatMoney,
  formatPrice,
  localFactor,
  priceValue,
} from './economy.js';

const entry = (
  id: string,
  name: string,
  type: string,
  fields: Record<string, unknown> = {},
  parentId: string | null = null,
): Entry => ({
  id,
  name,
  type,
  aliases: [],
  summary: '',
  fields,
  image: null,
  tags: [],
  parentId,
  createdAt: '',
  updatedAt: '',
});

const crown = entry('crown', 'Crown', 'currency', {
  rate: 1,
  denominations: economyStarter('fantasy').currency.denominations,
});
const mark = entry('mark', 'Mark', 'currency', {
  rate: 3,
  denominations: [{ name: 'mark', value: 1 }],
}); // 1 mark = 3 pennies

describe('money', () => {
  it('breaks amounts into the largest denominations', () => {
    expect(formatMoney(240 + 5 * 12 + 3, crown)).toBe('1 crown, 5 shillings');
    expect(formatMoney(240 + 5 * 12 + 3, crown, 3)).toBe('1 crown, 5 shillings, 3 pennies');
    expect(formatMoney(1, crown)).toBe('1 penny');
    expect(formatMoney(0, crown)).toBe('0 pennies');
    expect(formatMoney(0.25, crown)).toBe('0.25 pennies');
    expect(formatMoney(2400000, crown)).toBe('10,000 crowns');
  });

  it('converts prices between currencies', () => {
    const sword = { amount: 5, currencyId: 'crown', denom: 'crown' };
    expect(priceValue(sword, [crown, mark])).toBe(1200);
    expect(formatPrice(sword, [crown, mark], mark)).toBe('400 marks');
    expect(formatPrice({ amount: 1, currencyId: 'gone', denom: 'x' }, [crown])).toBe(
      'Unknown currency',
    );
  });

  it('uses the smallest denomination when a price names an unknown one', () => {
    expect(priceValue({ amount: 4, currencyId: 'crown', denom: 'florin' }, [crown])).toBe(4);
  });
});

describe('local prices', () => {
  const coast = entry('coast', 'Salt Coast', 'region');
  const city = entry('city', 'Caer Linnet', 'settlement', {}, 'coast');
  const keep = entry('keep', 'Marrow Keep', 'settlement', {}, 'coast');
  const places = [coast, city, keep];
  const parentOf = (id: string) => places.find((p) => p.id === id)?.parentId ?? null;
  const salt = entry('salt', 'Salt', 'trade-good', {
    markets: [
      { placeId: 'coast', factor: 0.5, note: 'Pans everywhere' },
      { placeId: 'keep', factor: 1.5, note: 'Under siege' },
    ],
  });

  it('inherits a region price unless the place sets its own', () => {
    expect(localFactor(salt, 'city', parentOf)).toEqual({ factor: 0.5, from: 'coast' });
    expect(localFactor(salt, 'keep', parentOf)).toEqual({ factor: 1.5, from: 'keep' });
    expect(localFactor(salt, 'elsewhere', parentOf)).toEqual({ factor: 1, from: null });
  });
});

describe('economy issues', () => {
  it('finds unpriced goods, routes without goods or ends, and unissued currencies', () => {
    const salt = entry('salt', 'Salt', 'trade-good', {
      price: { amount: 2, currencyId: 'crown', denom: 'penny' },
      producedAt: ['coast'],
    });
    const silk = entry('silk', 'Silk', 'trade-good');
    const road = entry('road', 'Salt Road', 'trade-route', { from: 'coast', to: 'coast' });
    const issues = economyIssues([crown], [salt, silk], [road], () => 'the coast').map((i) => i.id);
    expect(issues).toEqual([
      'route-salt',
      'price-silk',
      'made-silk',
      'loop-road',
      'goods-road',
      'issuer-crown',
    ]);
  });
});

describe('starters', () => {
  it('prices every cost-of-living item in a real denomination', () => {
    for (const g of ['fantasy', 'scifi', 'modern', 'blank'] as const) {
      const s = economyStarter(g);
      const names = s.currency.denominations.map((d) => d.name);
      for (const item of s.costOfLiving) expect(names, `${g}: ${item.item}`).toContain(item.denom);
    }
  });
});
