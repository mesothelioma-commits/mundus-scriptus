import { useEffect, useState, type ReactNode } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import {
  cleanTitle,
  countWords,
  type BinderBook,
  type BookLayout,
  type Scene,
  type SceneMeta,
  type SceneStatus,
} from '@wb/core/shared';
import { patch } from '@/lib/api';
import { keys, useCurrentWorld, useEntries, useScene } from '@/lib/queries';
import { RescuedTextBanner, SceneConflictDialog } from './SceneConflict';
import { cn } from '@/lib/cn';
import { Select, Textarea } from '@/components/ui/Field';
import { toastError } from '@/components/ui/Toast';
import { baseExtensions } from './extensions';
import { useEntityExtensions } from '@/features/reference/useEntityExtensions';
import { FindBar } from './FindBar';
import { Toolbar } from './Toolbar';
import { STATUS_LABEL } from './Binder';
import { sceneText, useAutosave, type SaveState } from './useAutosave';
import { useSession } from './session';
import { SceneEvents } from '@/features/timeline/EventLinks';
import { useUi } from '@/app/store';
import { useManuscriptLabels } from './labels';
import { CommentHighlights } from '@/features/comments/CommentHighlights';
import { startComment, useCommentsUi } from '@/features/comments/store';
import { useOpenScene } from '@/features/drafts/openScene';

export function SceneEditor({
  sceneId,
  book,
  onSaveState,
  toolbarLeading,
}: {
  sceneId: string;
  book: BinderBook;
  onSaveState: (s: SaveState) => void;
  /** Placed at the start of the toolbar (the binder button on small screens). */
  toolbarLeading?: ReactNode;
}) {
  const scene = useScene(sceneId);
  if (scene.isPending) return <div className="flex-1" aria-busy="true" />;
  if (scene.isError) return <div className="p-8 text-danger">{scene.error.message}</div>;
  return (
    <LoadedEditor
      scene={scene.data}
      book={book}
      onSaveState={onSaveState}
      toolbarLeading={toolbarLeading}
    />
  );
}

function LoadedEditor({
  scene,
  book,
  onSaveState,
  toolbarLeading,
}: {
  scene: Scene;
  book: BinderBook;
  onSaveState: (s: SaveState) => void;
  toolbarLeading?: ReactNode;
}) {
  const qc = useQueryClient();
  const editorWidth = useUi((s) => s.editorWidth);
  const setLayout = (layout: BookLayout) =>
    patch(`/books/${book.id}`, { layout })
      .then(() => qc.invalidateQueries({ queryKey: keys.binder }))
      .catch(toastError);
  const track = useSession((s) => s.track);
  const entity = useEntityExtensions();
  const [findOpen, setFindOpen] = useState(false);

  const editor = useEditor({
    extensions: [...baseExtensions(), ...entity.extensions],
    content: (scene.content as object | null) ?? '',
    editorProps: {
      attributes: {
        class: 'prose-manuscript manuscript-editor',
        'aria-label': 'Scene text',
        spellcheck: 'true',
      },
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
          event.preventDefault();
          setFindOpen(true);
          return true;
        }
        // Ctrl+Alt+M: comment on the selection, as in Word.
        if ((event.ctrlKey || event.metaKey) && event.altKey && event.key.toLowerCase() === 'm') {
          const ed = useCommentsUi.getState().editor;
          if (ed) startComment(ed, scene.id);
          event.preventDefault();
          return true;
        }
        return false;
      },
    },
    onCreate: ({ editor: e }) => track(scene.id, countWords(sceneText(e))),
    onUpdate: ({ editor: e }) => track(scene.id, countWords(sceneText(e))),
  });

  const worldId = useCurrentWorld().data?.world.id ?? '';
  const save = useAutosave(scene, worldId, editor, entity.onSaved);
  // Let copying from a draft save this scene first and then reload it.
  useEffect(() => useOpenScene.getState().register(scene.id, save.flush), [scene.id, save.flush]);
  // Let the comments panel reach this scene's text.
  useEffect(() => {
    if (!editor) return;
    useCommentsUi.getState().attach(editor, scene.id);
    return () => useCommentsUi.getState().detach(editor);
  }, [editor, scene.id]);
  useEffect(() => onSaveState(save.state), [save.state, onSaveState]);

  if (!editor) return null;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-writing-area>
      <div className="border-b bg-surface px-4 py-1.5 max-sm:px-2 short:py-0.5">
        <Toolbar
          leading={toolbarLeading}
          editor={editor}
          onFind={() => setFindOpen(true)}
          onComment={() => startComment(editor, scene.id)}
          layout={book.layout}
          onLayout={setLayout}
        />
      </div>
      {findOpen && <FindBar editor={editor} onClose={() => setFindOpen(false)} />}
      <RescuedTextBanner scene={scene} worldId={worldId} bookId={book.id} editor={editor} />
      <SceneConflictDialog
        scene={scene}
        bookId={book.id}
        theirs={save.conflict}
        overwrite={save.overwrite}
      />
      <div
        className="min-h-0 flex-1 overflow-y-auto"
        onClick={(e) => e.target === e.currentTarget && editor.commands.focus('end')}
      >
        <article className="ms-page" data-layout={book.layout} data-width={editorWidth}>
          <SceneHeader scene={scene} editor={editor} />
          <EditorContent editor={editor} />
        </article>
      </div>
      {entity.overlay(editor)}
      <CommentHighlights editor={editor} sceneId={scene.id} />
    </div>
  );
}

function SceneHeader({ scene, editor }: { scene: SceneMeta; editor: Editor }) {
  const qc = useQueryClient();
  const labels = useManuscriptLabels();
  const characters = useEntries('character');
  const [title, setTitle] = useState(cleanTitle(scene.title));
  const [synopsis, setSynopsis] = useState(scene.synopsis);
  const [savedSynopsis, setSavedSynopsis] = useState(scene.synopsis);
  if (scene.synopsis !== savedSynopsis) {
    // Written elsewhere (a scene card's "Write synopsis"): show the new one.
    setSavedSynopsis(scene.synopsis);
    setSynopsis(scene.synopsis);
  }
  const [showDetails, setShowDetails] = useState(false);

  const update = (body: Partial<SceneMeta>) =>
    patch<Scene>(`/scenes/${scene.id}`, body)
      .then((s) => {
        qc.setQueryData<Scene>(keys.scene(scene.id), (old) =>
          old ? { ...old, ...s, content: old.content } : s,
        );
        void qc.invalidateQueries({ queryKey: keys.binder });
      })
      .catch(toastError);

  // Scenes are numbered by the app, so a title is optional and a typed-in number is dropped.
  const commitTitle = () => {
    const t = cleanTitle(title.trim());
    setTitle(t);
    if (t !== cleanTitle(scene.title)) void update({ title: t });
  };

  return (
    <header className="mb-8 font-ui text-base max-sm:mb-5">
      <p className="mb-1 text-sm font-medium tracking-wide text-muted" data-testid="scene-place">
        {labels.chapter.get(scene.chapterId)}
        {labels.sceneNumber.has(scene.id) && ` · Scene ${labels.sceneNumber.get(scene.id)}`}
      </p>
      <input
        aria-label="Scene title"
        placeholder="Untitled scene"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={commitTitle}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitTitle();
            editor.commands.focus('start');
          }
        }}
        className="w-full bg-transparent font-heading text-2xl font-medium short:text-2xl sm:text-display tracking-tight outline-none placeholder:text-muted"
        style={{ fontVariationSettings: '"opsz" 48' }}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted">
        <label className="flex items-center gap-1.5">
          <span className="sr-only">Status</span>
          <Select
            value={scene.status}
            onChange={(e) => void update({ status: e.target.value as SceneStatus })}
            className="h-7 w-auto py-0 text-sm"
          >
            {(Object.keys(STATUS_LABEL) as SceneStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex items-center gap-1.5">
          Point of view
          <Select
            value={scene.povEntryId ?? ''}
            onChange={(e) => void update({ povEntryId: e.target.value || null })}
            className="h-7 w-auto max-w-[14rem] py-0 text-sm"
          >
            <option value="">None</option>
            {characters.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </label>
        <button
          type="button"
          onClick={() => setShowDetails((s) => !s)}
          className="flex items-center gap-1 hover:text-ink"
          aria-expanded={showDetails}
        >
          Synopsis
          <ChevronDown
            className={cn('size-3.5 transition-transform', showDetails && 'rotate-180')}
          />
        </button>
      </div>
      <SceneEvents sceneId={scene.id} />
      {showDetails && (
        <Textarea
          aria-label="Scene synopsis"
          placeholder="What happens in this scene, in a sentence or two"
          value={synopsis}
          onChange={(e) => setSynopsis(e.target.value)}
          onBlur={() => synopsis !== scene.synopsis && void update({ synopsis })}
          className="mt-3 text-base"
        />
      )}
    </header>
  );
}
