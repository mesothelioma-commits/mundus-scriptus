import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Editor } from '@tiptap/core';
import type { BinderBook, Scene } from '@wb/core/shared';
import { ApiError, patch } from '@/lib/api';
import { keys } from '@/lib/queries';
import { rescueScene } from './rescue';

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'error' | 'conflict';

const DELAY = 700;

export function sceneText(editor: Editor): string {
  return editor.getText({ blockSeparator: '\n\n' });
}

/**
 * Saves the scene shortly after typing stops, and immediately when switching scenes or
 * closing the window, so writing is never lost.
 *
 * Each save says which text it was written on top of (`baseContentHash`). If another device
 * saved this scene since, the server refuses and `conflict` holds its version until the
 * writer chooses what to keep. If the world itself was switched by another device, the
 * unsaved text is kept on this device (see rescue.ts) rather than dropped.
 */
export function useAutosave(
  scene: Scene,
  worldId: string,
  editor: Editor | null,
  onSaved?: (scene: Scene) => void,
) {
  const sceneId = scene.id;
  const qc = useQueryClient();
  const [state, setState] = useState<SaveState>('saved');
  const [conflict, setConflict] = useState<Scene | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(false);
  const inFlight = useRef<Promise<void> | null>(null);
  const base = useRef(scene.contentHash);
  const blocked = useRef(false);

  const applySaved = useCallback(
    (saved: Scene) => {
      base.current = saved.contentHash;
      qc.setQueryData(keys.scene(sceneId), saved);
      qc.setQueryData<BinderBook[]>(keys.binder, (books) =>
        books?.map((b) => ({
          ...b,
          chapters: b.chapters.map((c) => ({
            ...c,
            scenes: c.scenes.map((s) =>
              s.id === sceneId ? { ...s, wordCount: saved.wordCount } : s,
            ),
          })),
        })),
      );
      void qc.invalidateQueries({ queryKey: keys.goals });
      onSaved?.(saved);
    },
    [qc, sceneId, onSaved],
  );

  const save = useCallback(async () => {
    if (!editor || editor.isDestroyed || !pending.current || blocked.current) return;
    pending.current = false;
    setState('saving');
    const content = editor.getJSON();
    const text = sceneText(editor);
    const run = patch<Scene>(`/scenes/${sceneId}`, {
      content,
      text,
      ...(base.current ? { baseContentHash: base.current } : {}),
    })
      .then((saved) => {
        applySaved(saved);
        setState(pending.current ? 'unsaved' : 'saved');
      })
      .catch((err: unknown) => {
        pending.current = true;
        if (err instanceof ApiError && err.code === 'scene_conflict') {
          blocked.current = true;
          setConflict((err.data as { scene: Scene }).scene);
          setState('conflict');
        } else if (err instanceof ApiError && err.code === 'world_changed') {
          blocked.current = true;
          rescueScene({ worldId, sceneId, title: scene.title, content, text });
          setState('error');
        } else {
          setState('error');
        }
      });
    inFlight.current = run;
    await run;
  }, [editor, sceneId, worldId, scene.title, applySaved]);

  const schedule = useCallback(() => {
    pending.current = true;
    if (blocked.current) return;
    setState('unsaved');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), DELAY);
  }, [save]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    await inFlight.current;
    await save();
  }, [save]);

  /** Save what's in the editor no matter what the scene holds now. */
  const overwrite = useCallback(async () => {
    if (!editor || editor.isDestroyed) return;
    const saved = await patch<Scene>(`/scenes/${sceneId}`, {
      content: editor.getJSON(),
      text: sceneText(editor),
    });
    applySaved(saved);
    blocked.current = false;
    pending.current = false;
    setConflict(null);
    setState('saved');
  }, [editor, sceneId, applySaved]);

  useEffect(() => {
    if (!editor) return;
    const onUpdate = ({
      transaction,
    }: {
      transaction: { docChanged: boolean; getMeta: (k: string) => unknown };
    }) => {
      if (transaction.docChanged && !transaction.getMeta('preventAutosave')) schedule();
    };
    editor.on('update', onUpdate);
    return () => {
      editor.off('update', onUpdate);
    };
  }, [editor, schedule]);

  // Save on scene switch / unmount and before the window closes.
  useEffect(() => {
    const beforeUnload = () => void flush();
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      void flush();
    };
  }, [flush]);

  // Closed while a save is held back (a conflict not yet decided, or the world switched by
  // another device): keep the unsaved text on this device instead of losing it.
  const latest = useRef({ editor, worldId, title: scene.title });
  useEffect(() => {
    latest.current = { editor, worldId, title: scene.title };
  }, [editor, worldId, scene.title]);
  useEffect(
    () => () => {
      const { editor: ed, worldId: w, title } = latest.current;
      if (!blocked.current || !pending.current || !ed || ed.isDestroyed) return;
      rescueScene({ worldId: w, sceneId, title, content: ed.getJSON(), text: sceneText(ed) });
    },
    [sceneId],
  );

  // Retry failed saves every few seconds.
  useEffect(() => {
    if (state !== 'error' || blocked.current) return;
    const t = setTimeout(() => void save(), 4000);
    return () => clearTimeout(t);
  }, [state, save]);

  return { state, flush, conflict, overwrite };
}
