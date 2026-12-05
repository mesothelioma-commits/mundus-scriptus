import { describe, expect, it } from 'vitest';
import { tempWorld } from '../test/helpers.js';
import { ConflictError } from '../errors.js';
import {
  FACTION,
  membershipsOf,
  rosterOf,
  standingBetween,
  standingsOf,
} from '../shared/factions.js';

describe('factions', () => {
  it('adds a Faction type to worlds without one, and tops up an existing one', () => {
    const blank = tempWorld('blank');
    expect(blank.codex.templates().some((t) => t.type === FACTION)).toBe(false);
    blank.factions.ensureTypes();
    expect(blank.codex.getTemplate(FACTION).fields.map((f) => f.key)).toContain('beliefs');

    const fantasy = tempWorld('fantasy');
    const before = fantasy.codex.getTemplate(FACTION).fields.map((f) => f.key);
    fantasy.factions.ensureTypes();
    const after = fantasy.codex.getTemplate(FACTION).fields.map((f) => f.key);
    expect(after.slice(0, before.length)).toEqual(before); // the world's own fields first
    expect(after).toContain('territory');
  });

  it('keeps standings on both sides, mirroring overlord and vassal', () => {
    const w = tempWorld('blank');
    const crown = w.factions.create('The Crown', 'Kingdom or nation');
    const march = w.factions.create('The March');
    w.factions.setStanding(crown.id, march.id, 'Overlord of', 'Since the treaty');
    const get = (id: string) => w.codex.getEntry(id);
    expect(standingBetween(get(crown.id), get(march.id))).toMatchObject({ stance: 'Overlord of' });
    expect(standingBetween(get(march.id), get(crown.id))).toMatchObject({
      stance: 'Vassal of',
      note: 'Since the treaty',
    });
    w.factions.setStanding(march.id, crown.id, null);
    expect(standingsOf(get(crown.id))).toEqual([]);
    expect(() => w.factions.setStanding(crown.id, crown.id, 'Allied')).toThrow(ConflictError);
  });

  it('reads the older Allies and Rivals fields, and replaces them when a standing is set', () => {
    const w = tempWorld('fantasy');
    const a = w.factions.create('Gulls');
    const b = w.factions.create('Terns');
    w.codex.updateEntry(a.id, { fieldsPatch: { rivals: [b.id] } });
    expect(standingBetween(w.codex.getEntry(b.id), w.codex.getEntry(a.id))?.stance).toBe('Rival');
    w.factions.setStanding(a.id, b.id, 'At war');
    expect(w.codex.getEntry(a.id).fields.rivals).toEqual([]);
    expect(standingBetween(w.codex.getEntry(b.id), w.codex.getEntry(a.id))?.stance).toBe('At war');
  });

  it('lists members, including people who name the faction among their affiliations', () => {
    const w = tempWorld('fantasy');
    const guild = w.factions.create('Saltwrights');
    const mara = w.codex.createEntry({ type: 'character', name: 'Mara' });
    const ode = w.codex.createEntry({
      type: 'character',
      name: 'Ode',
      fields: { affiliations: [guild.id] },
    });
    const m = w.factions.addMember(guild.id, {
      entryId: mara.id,
      role: 'Guildmistress',
      status: 'Active',
      note: '',
    });
    expect(() =>
      w.factions.addMember(guild.id, { entryId: mara.id, role: '', status: 'Active', note: '' }),
    ).toThrow(ConflictError);
    w.factions.updateMember(guild.id, m.id, { status: 'Former' });
    const all = w.codex.entries();
    const roster = rosterOf(w.codex.getEntry(guild.id), all);
    expect(roster.map((r) => [r.entry.name, r.member?.status ?? null])).toEqual([
      ['Mara', 'Former'],
      ['Ode', null],
    ]);
    expect(membershipsOf(ode.id, all).map((x) => x.faction.name)).toEqual(['Saltwrights']);
    w.factions.removeMember(guild.id, m.id);
    expect(membershipsOf(mara.id, w.codex.entries())).toEqual([]);
  });
});
