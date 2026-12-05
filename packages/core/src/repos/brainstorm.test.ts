import { describe, expect, it } from 'vitest';
import { tempDir, tempWorld } from '../test/helpers.js';
import { exportWorld, importWorld } from '../export/worldArchive.js';
import { NotFoundError } from '../errors.js';
import {
  FRAMEWORKS,
  INTERVIEW_QUESTIONS,
  beatsFromFramework,
  cardSynopsis,
  chapterPositions,
  drawSpark,
  isEmptyCard,
  parseBrainstormData,
  sceneCardSchema,
} from '../shared/brainstorm/index.js';

describe('brainstorm data', () => {
  it('loads partial or unreadable data with defaults', () => {
    const w = parseBrainstormData('character', { core: { want: 'Home' } });
    expect(w.core.want).toBe('Home');
    expect(w.core.need).toBe('');
    expect(w.voice.register).toBe('');
    expect(w.answers).toEqual([]);
    expect(parseBrainstormData('structure', 'junk').premise.logline).toBe('');
    expect(parseBrainstormData('board', null)).toEqual({ nodes: [], edges: [] });
  });

  it('has sound frameworks and questions', () => {
    for (const fw of FRAMEWORKS) {
      const positions = fw.beats.map((b) => b.position ?? 0);
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      expect(new Set(fw.beats.map((b) => b.name)).size).toBe(fw.beats.length);
    }
    expect(new Set(INTERVIEW_QUESTIONS.map((q) => q.id)).size).toBe(INTERVIEW_QUESTIONS.length);
    const beats = beatsFromFramework('fifteen-beats');
    expect(beats).toHaveLength(15);
    expect(new Set(beats.map((b) => b.id)).size).toBe(15);
  });

  it('builds a synopsis from a scene card', () => {
    const card = sceneCardSchema.parse({
      pov: 'e1',
      setting: 'e2',
      goal: 'find the ledger',
      conflict: 'but the archive is guarded',
      disaster: 'she is seen',
    });
    expect(isEmptyCard(sceneCardSchema.parse({}))).toBe(true);
    expect(isEmptyCard(card)).toBe(false);
    expect(cardSynopsis(card, (id) => ({ e1: 'Ysolde', e2: 'the Archive' })[id])).toBe(
      'Ysolde at the Archive: find the ledger. But the archive is guarded. She is seen.',
    );
  });

  it('draws the same spark from the same seed, using codex names', () => {
    const entries = [
      { name: 'Ysolde', type: 'character' },
      { name: 'Caer Linnet', type: 'settlement' },
    ];
    const a = drawSpark('whatif', 42, entries, 'fantasy');
    expect(drawSpark('whatif', 42, entries, 'fantasy')).toEqual(a);
    expect(drawSpark('dice', 7, entries).faces).toHaveLength(6);
    const many = Array.from({ length: 40 }, (_, i) => drawSpark('whatif', i, entries).text);
    expect(many.some((t) => t.includes('Ysolde'))).toBe(true);
    expect(many.every((t) => !t.includes('{'))).toBe(true);
  });
});

describe('BrainstormRepo', () => {
  it('creates, merges and deletes brainstorms', () => {
    const w = tempWorld('blank');
    const card = w.brainstorms.create({ kind: 'scene', data: { goal: 'Escape' } });
    expect(card.data).toMatchObject({ goal: 'Escape', conflict: '' });
    const a = w.brainstorms.update(card.id, { dataPatch: { conflict: 'Locked door' } });
    expect(a.data).toMatchObject({ goal: 'Escape', conflict: 'Locked door' });
    expect(() => w.brainstorms.update(card.id, { dataPatch: { valueStart: 'maybe' } })).toThrow();
    expect(w.brainstorms.list({ kind: 'scene' })).toHaveLength(1);
    expect(w.brainstorms.list({ kind: 'board' })).toHaveLength(0);
    w.brainstorms.delete(card.id);
    expect(() => w.brainstorms.get(card.id)).toThrow(NotFoundError);
  });

  it('keeps cards when their scene is deleted, as loose ideas', () => {
    const w = tempWorld('blank');
    const book = w.manuscript.binder()[0]!;
    const scene = w.manuscript.createScene(book.chapters[0]!.id, 'Extra');
    const card = w.brainstorms.create({ kind: 'scene', subjectId: scene.id });
    expect(w.brainstorms.list({ subjectId: scene.id })).toHaveLength(1);
    w.manuscript.deleteScene(scene.id);
    expect(w.brainstorms.get(card.id).subjectId).toBe(scene.id);
    expect(w.brainstorms.list({ kind: 'scene' })[0]!.subjectId).toBeNull();
  });

  it('places chapters along the book by words', () => {
    const w = tempWorld('blank');
    const book = w.manuscript.binder()[0]!;
    const c1 = book.chapters[0]!;
    const c2 = w.manuscript.createChapter(book.id, 'Two');
    const s2 = w.manuscript.createScene(c2.id, 'S');
    w.manuscript.updateScene(c1.scenes[0]!.id, { text: 'one two three', content: null });
    w.manuscript.updateScene(s2.id, { text: 'four', content: null });
    const pos = chapterPositions(w.manuscript.binder()[0]!);
    expect(pos[c1.id]).toBe(0);
    expect(pos[c2.id]).toBe(75);
  });

  it('travels in world archives', async () => {
    const w = tempWorld('blank');
    w.brainstorms.create({
      kind: 'board',
      title: 'Ideas',
      data: { nodes: [{ id: 'n1', text: 'A' }] },
    });
    const zip = await exportWorld(w);
    const copy = await importWorld(tempDir(), zip);
    try {
      const [board] = copy.brainstorms.list({ kind: 'board' });
      expect(board!.title).toBe('Ideas');
      expect(board!.data).toMatchObject({ nodes: [{ id: 'n1', text: 'A' }] });
    } finally {
      copy.close();
    }
  });
});
