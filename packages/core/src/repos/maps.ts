import { newId, now, type Db } from '../db/database.js';
import { ConflictError, NotFoundError } from '../errors.js';
import {
  createMapInput,
  createPinInput,
  type CreateMapInput,
  type CreatePinInput,
  type UpdateMapInput,
  type UpdatePinInput,
} from '../shared/schemas.js';
import type { MapPin, PinColor, PinIcon, WorldMap } from '../shared/types.js';

interface MapRow {
  id: string;
  name: string;
  image: string;
  width: number;
  height: number;
  entry_id: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}
interface PinRow {
  id: string;
  map_id: string;
  entry_id: string | null;
  child_map_id: string | null;
  label: string;
  note: string;
  x: number;
  y: number;
  icon: string;
  color: string;
  layer: string;
  created_at: string;
  updated_at: string;
}

const toMap = (r: MapRow): WorldMap => ({
  id: r.id,
  name: r.name,
  image: r.image,
  width: r.width,
  height: r.height,
  entryId: r.entry_id,
  position: r.position,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const toPin = (r: PinRow): MapPin => ({
  id: r.id,
  mapId: r.map_id,
  entryId: r.entry_id,
  childMapId: r.child_map_id,
  label: r.label,
  note: r.note,
  x: r.x,
  y: r.y,
  icon: r.icon as PinIcon,
  color: r.color as PinColor,
  layer: r.layer,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export class MapsRepo {
  constructor(private db: Db) {}

  maps(): WorldMap[] {
    return this.db.all<MapRow>('SELECT * FROM map ORDER BY position').map(toMap);
  }

  getMap(id: string): WorldMap {
    const row = this.db.get<MapRow>('SELECT * FROM map WHERE id = ?', [id]);
    if (!row) throw new NotFoundError('Map');
    return toMap(row);
  }

  createMap(raw: CreateMapInput): WorldMap {
    const input = createMapInput.parse(raw);
    const id = newId();
    const t = now();
    const max = this.db.get<{ m: number | null }>('SELECT MAX(position) AS m FROM map');
    this.db.run(
      `INSERT INTO map (id, name, image, width, height, entry_id, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name,
        input.image,
        input.width,
        input.height,
        input.entryId,
        (max?.m ?? -1) + 1,
        t,
        t,
      ],
    );
    return this.getMap(id);
  }

  updateMap(id: string, input: UpdateMapInput): WorldMap {
    this.getMap(id);
    const sets: string[] = [];
    const vals: (string | null)[] = [];
    if (input.name !== undefined) {
      sets.push('name = ?');
      vals.push(input.name);
    }
    if (input.entryId !== undefined) {
      sets.push('entry_id = ?');
      vals.push(input.entryId);
    }
    this.db.run(`UPDATE map SET ${[...sets, 'updated_at = ?'].join(', ')} WHERE id = ?`, [
      ...vals,
      now(),
      id,
    ]);
    return this.getMap(id);
  }

  deleteMap(id: string) {
    if (this.db.run('DELETE FROM map WHERE id = ?', [id]).changes === 0)
      throw new NotFoundError('Map');
  }

  /** Maps that lead to this one through a pin, nearest first (for breadcrumbs). */
  parents(mapId: string): WorldMap[] {
    const out: WorldMap[] = [];
    const seen = new Set([mapId]);
    let current = mapId;
    for (;;) {
      const row = this.db.get<{ map_id: string }>(
        'SELECT map_id FROM map_pin WHERE child_map_id = ? LIMIT 1',
        [current],
      );
      if (!row || seen.has(row.map_id)) break;
      seen.add(row.map_id);
      out.push(this.getMap(row.map_id));
      current = row.map_id;
    }
    return out;
  }

  pins(mapId: string): MapPin[] {
    return this.db
      .all<PinRow>('SELECT * FROM map_pin WHERE map_id = ? ORDER BY created_at', [mapId])
      .map(toPin);
  }

  getPin(id: string): MapPin {
    const row = this.db.get<PinRow>('SELECT * FROM map_pin WHERE id = ?', [id]);
    if (!row) throw new NotFoundError('Pin');
    return toPin(row);
  }

  createPin(raw: CreatePinInput): MapPin {
    const input = createPinInput.parse(raw);
    this.getMap(input.mapId);
    if (input.childMapId === input.mapId)
      throw new ConflictError('A pin cannot open the map it is on');
    const id = newId();
    const t = now();
    this.db.run(
      `INSERT INTO map_pin (id, map_id, entry_id, child_map_id, label, note, x, y, icon, color, layer, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.mapId,
        input.entryId,
        input.childMapId,
        input.label,
        input.note,
        input.x,
        input.y,
        input.icon,
        input.color,
        input.layer,
        t,
        t,
      ],
    );
    return this.getPin(id);
  }

  updatePin(id: string, input: UpdatePinInput): MapPin {
    const pin = this.getPin(id);
    if (input.childMapId && input.childMapId === pin.mapId)
      throw new ConflictError('A pin cannot open the map it is on');
    const cols: Record<string, string | number | null | undefined> = {
      x: input.x,
      y: input.y,
      entry_id: input.entryId,
      child_map_id: input.childMapId,
      label: input.label,
      note: input.note,
      icon: input.icon,
      color: input.color,
      layer: input.layer,
    };
    const entries = Object.entries(cols).filter(([, v]) => v !== undefined) as [
      string,
      string | number | null,
    ][];
    this.db.run(
      `UPDATE map_pin SET ${[...entries.map(([k]) => `${k} = ?`), 'updated_at = ?'].join(', ')} WHERE id = ?`,
      [...entries.map(([, v]) => v), now(), id],
    );
    return this.getPin(id);
  }

  deletePin(id: string) {
    if (this.db.run('DELETE FROM map_pin WHERE id = ?', [id]).changes === 0)
      throw new NotFoundError('Pin');
  }

  /** Where an entry is pinned, for "on maps" links on its page. */
  pinsForEntry(entryId: string): { mapId: string; mapName: string; pinId: string }[] {
    return this.db.all(
      `SELECT m.id AS mapId, m.name AS mapName, p.id AS pinId
       FROM map_pin p JOIN map m ON m.id = p.map_id
       WHERE p.entry_id = ? ORDER BY m.position`,
      [entryId],
    );
  }
}
