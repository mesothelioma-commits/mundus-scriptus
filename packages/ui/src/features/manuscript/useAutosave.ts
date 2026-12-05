import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Editor } from '@tiptap/core';
import type { BinderBook, Scene } from '@wb/core/shared';
import { patch } from '@/lib/api';
import { keys } from '@/lib/queries';

export type SaveState = 'saved' | 'unsaved' | 'saving' | 'error';

const DELAY = 700;

export function sceneText(editor: Editor): string {
  return editor.getText({ blockSeparator: '\n\n' });
}

/**
 * Saves the scene shortly after typing stops, and immediately when switching scenes or
 * closing the window, so writing is never lost.
 */
export function useAutosave(
  sceneId: string,
  editor: Editor | null,
  onSaved?: (scene: Scene) => void,
) {
  const qc = useQueryClient();
  const [state, setState] = useState<SaveState>('saved');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(false);
  const inFlight = useRef<Promise<void> | null>(null);

  const save = useCallback(async () => {
    if (!editor || editor.isDestroyed || !pending.current) return;
    pending.current = false;
    setState('saving');
    const body = { content: editor.getJSON(), text: sceneText(editor) };
    const run = patch<Scene>(`/scenes/${sceneId}`, body)
      .then((scene) => {
        qc.setQueryData(keys.scene(sceneId), scene);
        qc.setQueryData<BinderBook[]>(keys.binder, (books) =>
          books?.map((b) => ({
            ...b,
            chapters: b.chapters.map((c) => ({
              ...c,
              scenes: c.scenes.map((s) =>
                s.id === sceneId ? { ...s, wordCount: scene.wordCount } : s,
              ),
            })),
          })),
        );
        void qc.invalidateQueries({ queryKey: keys.goals });
        onSaved?.(scene);
        setState(pending.current ? 'unsaved' : 'saved');
      })
      .catch(() => {
        pending.current = true;
        setState('error');
      });
    inFlight.current = run;
    await run;
  }, [editor, sceneId, qc, onSaved]);

  const schedule = useCallback(() => {
    pending.current = true;
    setState('unsaved');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), DELAY);
  }, [save]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    await inFlight.current;
    await save();
  }, [save]);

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

  // Retry failed saves every few seconds.
  useEffect(() => {
    if (state !== 'error') return;
    const t = setTimeout(() => void save(), 4000);
    return () => clearTimeout(t);
  }, [state, save]);

  return { state, flush };
}
