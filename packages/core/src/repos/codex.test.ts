import { describe, expect, it } from 'vitest';
import { tempWorld } from '../test/helpers.js';
import { ConflictError } from '../errors.js';
import { toFtsQuery } from './search.js';

describe('codex', () => {
  it('creates, updates and lists entries by type', () => {
    const { codex } = tempWorld();
    const ysolde = codex.createEntry({
      type: 'character',
      name: 'Ysolde Varr',
      aliases: ['the Tide-reader'],
    });
    codex.createEntry({ type: 'settlement', name: 'Caer Linnet' });
    expect(codex.entries({ type: 'character' }).map((e) => e.name)).toEqual(['Ysolde Varr']);
    const updated = codex.updateEntry(ysolde.id, { fields: { age: '34' }, tags: ['Protagonist'] });
    expect(updated.fields).toEqual({ age: '34' });
    expect(updated.aliases).toEqual(['the Tide-reader']);
  });

  it('merges field patches so separate editors never undo each other', () => {
    const { codex } = tempWorld();
    const e = codex.createEntry({
      type: 'character',
      name: 'A',
      fields: { age: '30', role: 'Minor' },
    });
    codex.updateEntry(e.id, { fieldsPatch: { age: '31' } });
    codex.updateEntry(e.id, { fieldsPatch: { occupation: 'Smith', role: null } });
    expect(codex.getEntry(e.id).fields).toEqual({ age: '31', occupation: 'Smith' });
  });

  it('nests entries and refuses loops', () => {
    const { codex } = tempWorld();
    const coast = codex.createEntry({ type: 'region', name: 'Salt Coast' });
    const city = codex.createEntry({ type: 'settlement', name: 'Caer Linnet', parentId: coast.id });
    expect(codex.entries({ parentId: coast.id }).map((e) => e.id)).toEqual([city.id]);
    expect(() => codex.updateEntry(coast.id, { parentId: city.id })).toThrow(ConflictError);
    expect(() => codex.updateEntry(coast.id, { parentId: coast.id })).toThrow(ConflictError);
  });

  it('finds entries by name, alias, field text and accents', () => {
    const w = tempWorld();
    w.codex.createEntry({ type: 'character', name: 'Ysolde Varr', aliases: ['Tide-reader'] });
    const city = w.codex.createEntry({ type: 'settlement', name: 'Caer Linnet' });
    w.codex.updateEntry(city.id, { fields: { economy: 'Salt and bells' } });
    w.codex.createEntry({ type: 'character', name: 'Émile Roux' });
    expect(w.search('ysol').map((h) => h.title)).toEqual(['Ysolde Varr']);
    expect(w.search('tide').map((h) => h.title)).toEqual(['Ysolde Varr']);
    expect(w.search('bells').map((h) => h.title)).toEqual(['Caer Linnet']);
    expect(w.search('emile').map((h) => h.title)).toEqual(['Émile Roux']);
  });

  it('turns user input into a safe search query', () => {
    expect(toFtsQuery('caer "lin')).toBe('"caer"* "lin"*');
    expect(toFtsQuery('NEAR( OR *')).toBe('"NEAR"* "OR"*');
    expect(toFtsQuery('  ...  ')).toBeNull();
  });

  it('manages entry types and protects ones in use', () => {
    const { codex } = tempWorld('blank');
    const t = codex.createTemplate({
      type: 'spell',
      label: 'Spell',
      plural: 'Spells',
      shape: 'diamond',
      nestable: false,
      fields: [{ key: 'cost', label: 'Cost', kind: 'text' }],
    });
    expect(t.builtIn).toBe(false);
    const fireball = codex.createEntry({ type: 'spell', name: 'Fireball' });
    expect(() => codex.deleteTemplate('spell')).toThrow(ConflictError);

    codex.updateTemplate('spell', {
      ...t,
      type: 'incantation',
      label: 'Incantation',
      plural: 'Incantations',
    });
    expect(codex.getEntry(fireball.id).type).toBe('incantation');
    expect(() => codex.createTemplate({ ...t, type: 'character' })).toThrow(ConflictError);
  });

  it('records relations and appearances', () => {
    const w = tempWorld();
    const a = w.codex.createEntry({ type: 'character', name: 'A' });
    const b = w.codex.createEntry({ type: 'character', name: 'B' });
    w.codex.createRelation({ fromId: a.id, toId: b.id, label: 'sister of' });
    expect(w.codex.relationsFor(b.id)).toHaveLength(1);
    expect(() => w.codex.createRelation({ fromId: a.id, toId: a.id, label: 'self' })).toThrow(
      ConflictError,
    );

    const scene = w.manuscript.binder()[0]!.chapters[0]!.scenes[0]!;
    w.codex.setMentions(scene.id, { [a.id]: 3, missing: 2 });
    expect(w.codex.appearances(a.id)).toEqual([
      {
        sceneId: scene.id,
        sceneTitle: '',
        chapterTitle: '',
        bookTitle: 'Book one',
        count: 3,
      },
    ]);
    w.codex.deleteEntry(a.id);
    expect(w.codex.relationsFor(b.id)).toHaveLength(0);
  });
});
