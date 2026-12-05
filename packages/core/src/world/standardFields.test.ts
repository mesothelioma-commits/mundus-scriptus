import { describe, expect, it } from 'vitest';
import { tempDir, tempWorld } from '../test/helpers.js';
import { genrePack, STANDARD_FIELDS } from '../shared/genres.js';
import { mergeFields, openWorld } from './world.js';
import { exportWorld, importWorld } from '../export/worldArchive.js';

const keys = (fields: { key: string }[]) => fields.map((f) => f.key);

describe('standard fields', () => {
  it('gives characters the same detail fields in every genre, blank included', () => {
    const core = keys(STANDARD_FIELDS.character!);
    for (const genre of ['fantasy', 'scifi', 'modern', 'blank'] as const) {
      const character = genrePack(genre).find((t) => t.type === 'character')!;
      expect(keys(character.fields)).toEqual(expect.arrayContaining(core));
    }
    const blankPlace = genrePack('blank').find((t) => t.type === 'place')!;
    expect(keys(blankPlace.fields)).toEqual(expect.arrayContaining(keys(STANDARD_FIELDS.place!)));
  });

  it('merges in missing fields, keeping the world’s own versions and additions in place', () => {
    const merged = mergeFields(
      [
        { key: 'role', label: 'Role', kind: 'text' },
        { key: 'description', label: 'Description', kind: 'longtext' },
      ],
      STANDARD_FIELDS.character!,
    );
    expect(keys(merged).slice(0, 3)).toEqual(['role', 'description', 'age']);
    expect(merged[0]).toEqual({ key: 'role', label: 'Role', kind: 'text' }); // kept as it was
    expect(keys(merged)).toEqual(expect.arrayContaining(['personality', 'appearance', 'arc']));
  });

  it('upgrades a world made with the old, thin Blank pack once, without losing data', () => {
    const w = tempWorld('blank');
    // Recreate an early Blank world: two-field characters, and no record of the upgrade.
    const thin = [
      { key: 'role', label: 'Role', kind: 'text' as const },
      { key: 'description', label: 'Description', kind: 'longtext' as const },
    ];
    const tpl = w.codex.getTemplate('character');
    w.codex.updateTemplate('character', { ...tpl, fields: thin });
    w.db.run("DELETE FROM world_data WHERE key = 'upgrade:standard-fields'");
    const e = w.codex.createEntry({
      type: 'character',
      name: 'Ysolde',
      fields: { role: 'Lead', description: 'Tall and patient.' },
    });
    w.close();

    const reopened = openWorld(w.dir);
    const fields = keys(reopened.codex.getTemplate('character').fields);
    expect(fields).toEqual(expect.arrayContaining(['personality', 'appearance', 'backstory']));
    expect(fields.slice(0, 2)).toEqual(['role', 'description']);
    expect(reopened.codex.getEntry(e.id).fields).toMatchObject({
      role: 'Lead',
      description: 'Tall and patient.',
    });

    // A field the writer deletes afterwards stays deleted.
    const t2 = reopened.codex.getTemplate('character');
    reopened.codex.updateTemplate('character', {
      ...t2,
      fields: t2.fields.filter((f) => f.key !== 'personality'),
    });
    reopened.close();
    const again = openWorld(w.dir);
    expect(keys(again.codex.getTemplate('character').fields)).not.toContain('personality');
    again.close();
  });
});

describe('later standard fields and the character workshop link', () => {
  const oldWorld = () => {
    const w = tempWorld('fantasy');
    // A v0.8 world: first upgrade done (stored as true), no need/lie/contradiction/secret.
    const t = w.codex.getTemplate('character');
    const fresh = ['need', 'lie', 'contradiction', 'secret'];
    w.codex.updateTemplate('character', {
      ...t,
      fields: t.fields.filter((f) => !fresh.includes(f.key) && f.key !== 'personality'),
    });
    w.db.run("UPDATE world_data SET value = 'true' WHERE key = 'upgrade:standard-fields'");
    w.db.run("DELETE FROM world_data WHERE key = 'upgrade:workshop-core-link'");
    return w;
  };

  it('adds the v2 fields once, after What they fear, without bringing back deleted ones', () => {
    const w = oldWorld();
    w.close();
    const again = openWorld(w.dir);
    const fields = keys(again.codex.getTemplate('character').fields);
    const at = fields.indexOf('fears');
    expect(fields.slice(at + 1, at + 5)).toEqual(['need', 'lie', 'contradiction', 'secret']);
    expect(fields).not.toContain('personality'); // the writer deleted it before
    const t = again.codex.getTemplate('character');
    again.codex.updateTemplate('character', {
      ...t,
      fields: t.fields.filter((f) => f.key !== 'secret'),
    });
    again.close();
    const third = openWorld(w.dir);
    expect(keys(third.codex.getTemplate('character').fields)).not.toContain('secret');
    third.close();
  });

  it('copies workshop core answers into the Codex once, keeping what is already there', () => {
    const w = oldWorld();
    const make = (name: string, fields: Record<string, string>) =>
      w.codex.createEntry({ type: 'character', name, fields });
    const empty = make('Ysolde', {});
    const same = make('Maren', { wants: 'The tide.' });
    const differ = make('Corvin', { wants: 'Gold.', arc: 'Greedy to generous.' });
    const core = (c: Record<string, string>) => ({ core: c });
    w.brainstorms.create({
      kind: 'character',
      subjectId: empty.id,
      data: core({
        want: 'Her mother back.',
        fear: 'Deep water.',
        arcFrom: 'afraid',
        arcTo: 'free',
      }),
    });
    w.brainstorms.create({
      kind: 'character',
      subjectId: same.id,
      data: core({ want: 'The tide.' }),
    });
    w.brainstorms.create({
      kind: 'character',
      subjectId: differ.id,
      data: core({ want: 'Respect.', secret: 'He burned the archive.' }),
    });
    w.close();

    const again = openWorld(w.dir);
    expect(again.codex.getEntry(empty.id).fields).toMatchObject({
      wants: 'Her mother back.',
      fears: 'Deep water.',
      arc: 'From afraid to free',
    });
    expect(again.codex.getEntry(same.id).fields.wants).toBe('The tide.');
    expect(again.codex.getEntry(differ.id).fields).toMatchObject({
      wants: `Gold.\n\nRespect.`,
      arc: 'Greedy to generous.',
      secret: 'He burned the archive.',
    });
    // Runs once: editing the Codex afterwards isn't undone on the next open.
    again.codex.updateEntry(empty.id, { fieldsPatch: { wants: '' } });
    again.close();
    const third = openWorld(w.dir);
    expect(third.codex.getEntry(empty.id).fields.wants).toBe('');
    third.close();
  });
});

describe('world tools and comments', () => {
  it('remembers which tools are switched off', () => {
    const w = tempWorld();
    expect(w.tools.disabled).toEqual([]);
    w.setTools({ disabled: ['magic', 'economy'] });
    expect(w.tools.disabled).toEqual(['magic', 'economy']);
  });

  it('keeps comments with their scene, in manuscript order, and through an archive', async () => {
    const w = tempWorld();
    const book = w.manuscript.binder()[0]!;
    const s1 = book.chapters[0]!.scenes[0]!;
    const s2 = w.manuscript.createScene(book.chapters[0]!.id, 'Second');
    const b = w.comments.create({ sceneId: s2.id, quote: 'bells', body: 'Too many bells?' });
    const a = w.comments.create({
      id: '11111111-1111-4111-8111-111111111111',
      sceneId: s1.id,
      quote: 'salt road',
      body: 'Name the road?',
    });
    expect(w.comments.list().map((c) => c.id)).toEqual([a.id, b.id]);
    expect(w.comments.list(s2.id)).toHaveLength(1);
    expect(w.comments.update(a.id, { resolved: true })).toMatchObject({
      resolved: true,
      body: 'Name the road?',
    });

    const copy = await importWorld(tempDir(), await exportWorld(w));
    expect(copy.comments.list().map((c) => c.body)).toEqual(['Name the road?', 'Too many bells?']);
    copy.close();

    w.manuscript.deleteScene(s2.id);
    expect(w.comments.list().map((c) => c.id)).toEqual([a.id]);
  });
});

describe('deleting a comment', () => {
  it('takes its mark off the scene text and keeps other comments’ marks', () => {
    const w = tempWorld();
    const scene = w.manuscript.binder()[0]!.chapters[0]!.scenes[0]!;
    const a = w.comments.create({ sceneId: scene.id, quote: 'salt', body: 'a' });
    const b = w.comments.create({ sceneId: scene.id, quote: 'road', body: 'b' });
    const mark = (id: string) => ({ type: 'comment', attrs: { commentId: id } });
    w.manuscript.updateScene(scene.id, {
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'salt', marks: [mark(a.id), { type: 'bold' }] },
              { type: 'text', text: ' road', marks: [mark(b.id)] },
            ],
          },
        ],
      },
      text: 'salt road',
    });
    w.comments.delete(a.id);
    const json = JSON.stringify(w.manuscript.getScene(scene.id).content);
    expect(json).not.toContain(a.id);
    expect(json).toContain(b.id);
    expect(json).toContain('"bold"');
    expect(w.manuscript.getSceneText(scene.id)).toBe('salt road');
  });
});
