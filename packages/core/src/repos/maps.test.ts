import { describe, expect, it } from 'vitest';
import { tempWorld } from '../test/helpers.js';
import { ConflictError } from '../errors.js';

const IMG = '00000000-0000-4000-8000-000000000000.png';

describe('maps', () => {
  it('creates maps and pins linked to entries', () => {
    const w = tempWorld();
    const city = w.codex.createEntry({ type: 'settlement', name: 'Caer Linnet' });
    const map = w.maps.createMap({ name: 'The Salt Coast', image: IMG, width: 4000, height: 3000 });
    const pin = w.maps.createPin({
      mapId: map.id,
      x: 1200,
      y: 800,
      entryId: city.id,
      icon: 'city',
    });
    expect(w.maps.pins(map.id)).toEqual([pin]);
    expect(pin).toMatchObject({ layer: 'Places', color: 'accent', icon: 'city' });
    expect(w.maps.pinsForEntry(city.id)).toEqual([
      { mapId: map.id, mapName: 'The Salt Coast', pinId: pin.id },
    ]);
  });

  it('moves and restyles pins', () => {
    const w = tempWorld();
    const map = w.maps.createMap({ name: 'M', image: IMG, width: 100, height: 100 });
    const pin = w.maps.createPin({ mapId: map.id, x: 1, y: 2 });
    expect(
      w.maps.updatePin(pin.id, { x: 50, y: 60, color: 'danger', layer: 'Battles' }),
    ).toMatchObject({ x: 50, y: 60, color: 'danger', layer: 'Battles' });
  });

  it('nests maps through pins and builds breadcrumbs', () => {
    const w = tempWorld();
    const world = w.maps.createMap({ name: 'World', image: IMG, width: 100, height: 100 });
    const region = w.maps.createMap({ name: 'Region', image: IMG, width: 100, height: 100 });
    const city = w.maps.createMap({ name: 'City', image: IMG, width: 100, height: 100 });
    w.maps.createPin({ mapId: world.id, x: 1, y: 1, childMapId: region.id });
    w.maps.createPin({ mapId: region.id, x: 1, y: 1, childMapId: city.id });
    expect(w.maps.parents(city.id).map((m) => m.name)).toEqual(['Region', 'World']);
    expect(() => w.maps.createPin({ mapId: city.id, x: 0, y: 0, childMapId: city.id })).toThrow(
      ConflictError,
    );
  });

  it('survives cycles in nested maps', () => {
    const w = tempWorld();
    const a = w.maps.createMap({ name: 'A', image: IMG, width: 10, height: 10 });
    const b = w.maps.createMap({ name: 'B', image: IMG, width: 10, height: 10 });
    w.maps.createPin({ mapId: a.id, x: 0, y: 0, childMapId: b.id });
    w.maps.createPin({ mapId: b.id, x: 0, y: 0, childMapId: a.id });
    expect(w.maps.parents(a.id).map((m) => m.name)).toEqual(['B']);
  });

  it('keeps pins when their entry is deleted, and deletes pins with their map', () => {
    const w = tempWorld();
    const e = w.codex.createEntry({ type: 'region', name: 'Gone' });
    const map = w.maps.createMap({ name: 'M', image: IMG, width: 10, height: 10 });
    const pin = w.maps.createPin({ mapId: map.id, x: 0, y: 0, entryId: e.id, label: 'Old ruins' });
    w.codex.deleteEntry(e.id);
    expect(w.maps.getPin(pin.id)).toMatchObject({ entryId: null, label: 'Old ruins' });
    w.maps.deleteMap(map.id);
    expect(w.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM map_pin')!.n).toBe(0);
  });
});
