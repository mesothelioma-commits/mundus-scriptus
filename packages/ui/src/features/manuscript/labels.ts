import { useMemo } from 'react';
import { chapterLabel, chapterNumbers, sceneLabel, type BinderBook } from '@wb/core/shared';
import { useBinder } from '@/lib/queries';

export interface ManuscriptLabels {
  /** "Chapter 3 · The Race", or "Prologue" for an unnumbered chapter. */
  chapter: Map<string, string>;
  /** Chapter number by id, null when unnumbered. */
  chapterNumber: Map<string, number | null>;
  /** "Scene 2 · The Ambush". */
  scene: Map<string, string>;
  /** Scene number within its chapter. */
  sceneNumber: Map<string, number>;
  /** Where a scene sits: "Chapter 3 · The Race, Book one". */
  sceneWhere: Map<string, string>;
}

/** Numbered labels for every chapter and scene, worked out from their order in the binder. */
export function labelBinder(books: BinderBook[]): ManuscriptLabels {
  const out: ManuscriptLabels = {
    chapter: new Map(),
    chapterNumber: new Map(),
    scene: new Map(),
    sceneNumber: new Map(),
    sceneWhere: new Map(),
  };
  for (const book of books) {
    const numbers = chapterNumbers(book.chapters);
    for (const chapter of book.chapters) {
      const n = numbers.get(chapter.id) ?? null;
      const label = chapterLabel(chapter.title, n);
      out.chapter.set(chapter.id, label);
      out.chapterNumber.set(chapter.id, n);
      chapter.scenes.forEach((scene, i) => {
        out.scene.set(scene.id, sceneLabel(scene.title, i + 1));
        out.sceneNumber.set(scene.id, i + 1);
        out.sceneWhere.set(scene.id, `${label}, ${book.title}`);
      });
    }
  }
  return out;
}

export function useManuscriptLabels(): ManuscriptLabels {
  const binder = useBinder();
  return useMemo(() => labelBinder(binder.data ?? []), [binder.data]);
}
