import { useEffect } from 'react';
import type { Editor } from '@tiptap/core';
import { useComments } from '@/lib/queries';
import { revealPassage } from './CommentsPanel';
import { showComments, useCommentsUi } from './store';

const sel = (id: string) => `.manuscript-editor [data-comment-id="${CSS.escape(id)}"]`;

/**
 * Highlights the open comments' passages in the scene, opens a comment when its passage is
 * clicked, and scrolls to a comment chosen in the panel. Resolved and deleted comments leave
 * their passages unmarked to the eye.
 */
export function CommentHighlights({ editor, sceneId }: { editor: Editor; sceneId: string }) {
  const comments = useComments();
  const { activeId, draft, reveal } = useCommentsUi();

  const open = (comments.data ?? [])
    .filter((c) => c.sceneId === sceneId && !c.resolved)
    .map((c) => c.id);
  if (draft?.sceneId === sceneId) open.push(draft.id);

  // Clicking a highlighted passage shows its comment.
  useEffect(() => {
    const dom = editor.view.dom as HTMLElement;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-comment-id]');
      const id = el?.dataset.commentId;
      if (!id || !open.includes(id)) return;
      useCommentsUi.getState().setActive(id);
      showComments();
    };
    dom.addEventListener('click', onClick);
    return () => dom.removeEventListener('click', onClick);
  }, [editor, open.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  // A comment picked in the panel from another scene: scroll to it once this scene is shown.
  useEffect(() => {
    if (!reveal || !comments.data) return;
    if (comments.data.find((c) => c.id === reveal)?.sceneId !== sceneId) return;
    const t = setTimeout(() => {
      revealPassage(reveal);
      useCommentsUi.setState({ reveal: null });
    }, 50);
    return () => clearTimeout(t);
  }, [reveal, comments.data, sceneId]);

  if (!open.length) return null;
  const css = [
    `${open.map(sel).join(',\n')} {
      background: color-mix(in oklab, var(--wb-warning) 18%, transparent);
      border-bottom: 2px solid color-mix(in oklab, var(--wb-warning) 60%, transparent);
      cursor: pointer;
    }`,
    activeId && open.includes(activeId)
      ? `${sel(activeId)} { background: color-mix(in oklab, var(--wb-warning) 38%, transparent); }`
      : '',
  ].join('\n');
  return <style>{css}</style>;
}
