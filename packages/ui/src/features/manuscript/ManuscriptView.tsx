import { useEffect, useMemo, useState } from 'react';
import type { BinderBook } from '@wb/core/shared';
import { useBinder } from '@/lib/queries';
import { useUi } from '@/app/store';
import { useStatus } from '@/app/StatusBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Binder } from './Binder';
import { SceneEditor } from './SceneEditor';
import { Bookshelf } from './Bookshelf';
import { useOpenScene } from '@/features/drafts/openScene';
import { sessionWords, useSession } from './session';
import type { SaveState } from './useAutosave';
import { GoalStatus } from '@/features/goals/GoalStatus';

const SAVE_LABEL: Record<SaveState, string> = {
  saved: 'Saved',
  unsaved: 'Editing…',
  saving: 'Saving…',
  error: 'Couldn’t save. Retrying…',
  conflict: 'Changed on another device',
};

/** The Manuscript area: the bookshelf, or the binder and editor for writing. */
export function ManuscriptView() {
  const shelf = useUi((s) => s.shelf);
  return shelf ? <Bookshelf /> : <ManuscriptWorkspace />;
}

function ManuscriptWorkspace() {
  const binder = useBinder();
  const { sceneId, openScene } = useUi();
  const latest = useSession((s) => s.latest);
  const baseline = useSession((s) => s.baseline);
  const epoch = useOpenScene((s) => s.epoch);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const books = useMemo(() => binder.data ?? [], [binder.data]);

  const location = useMemo(() => locate(books, sceneId), [books, sceneId]);
  const rememberScene = useUi((s) => s.rememberScene);
  useEffect(() => {
    if (location) rememberScene(location.book.id, location.scene.id);
  }, [location, rememberScene]);

  // Open the first scene when nothing (or a deleted scene) is selected.
  useEffect(() => {
    if (!binder.data) return;
    if (!location) {
      const first = binder.data.flatMap((b) => b.chapters).flatMap((c) => c.scenes)[0];
      if (first?.id !== sceneId) openScene(first?.id ?? null);
    }
  }, [binder.data, location, sceneId, openScene]);

  const words = (id: string, fallback: number) => latest[id] ?? fallback;
  const chapterWords = location
    ? location.chapter.scenes.reduce((n, s) => n + words(s.id, s.wordCount), 0)
    : 0;
  const bookWords = location
    ? location.book.chapters.reduce(
        (n, c) => n + c.scenes.reduce((m, s) => m + words(s.id, s.wordCount), 0),
        0,
      )
    : 0;
  const sceneWords = location ? words(location.scene.id, location.scene.wordCount) : 0;
  const session = sessionWords({ latest, baseline });

  const setItems = useStatus((s) => s.setItems);
  useEffect(() => {
    if (!location) {
      setItems(null);
      return;
    }
    setItems(
      <>
        <span data-testid="scene-words">Scene: {sceneWords.toLocaleString()} words</span>
        <span>Chapter: {chapterWords.toLocaleString()}</span>
        <span>
          {location.book.title}: {bookWords.toLocaleString()}
        </span>
        <GoalStatus book={location.book} bookWords={bookWords} sessionWords={session} />
        <span className="flex items-center gap-1.5" data-testid="save-state">
          <span
            aria-hidden
            className={`size-1.5 rounded-full ${saveState === 'saved' ? 'bg-success' : saveState === 'error' || saveState === 'conflict' ? 'bg-danger' : 'bg-warning'}`}
          />
          {SAVE_LABEL[saveState]}
        </span>
      </>,
    );
  }, [location, sceneWords, chapterWords, bookWords, session, saveState, setItems]);
  useEffect(() => () => setItems(null), [setItems]);

  return (
    <div className="flex h-full min-h-0">
      <Binder words={latest} />
      {binder.isPending ? null : location ? (
        <SceneEditor
          key={`${location.scene.id}:${epoch}`}
          sceneId={location.scene.id}
          book={location.book}
          onSaveState={setSaveState}
        />
      ) : (
        <div className="flex-1">
          <EmptyState title="No scenes yet">
            Add a chapter or scene from the binder to start writing.
          </EmptyState>
        </div>
      )}
    </div>
  );
}

function locate(books: BinderBook[], sceneId: string | null) {
  if (!sceneId) return null;
  for (const book of books) {
    for (const chapter of book.chapters) {
      const scene = chapter.scenes.find((s) => s.id === sceneId);
      if (scene) return { book, chapter, scene };
    }
  }
  return null;
}
