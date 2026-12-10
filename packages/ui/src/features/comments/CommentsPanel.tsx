import { useState } from 'react';
import { Check, MessageSquare, RotateCcw, Trash2 } from 'lucide-react';
import type { Comment } from '@wb/core/shared';
import { commentsApi, useCommentMutation, useComments } from '@/lib/queries';
import { useUi } from '@/app/store';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { toastError } from '@/components/ui/Toast';
import { useManuscriptLabels } from '@/features/manuscript/labels';
import { useCommentsUi } from './store';

const when = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/** Comments on the manuscript: the open scene's, or the whole manuscript's, to read later. */
export function CommentsPanel() {
  const sceneId = useUi((s) => s.sceneId);
  const openScene = useUi((s) => s.openScene);
  const { draft, activeId, setActive } = useCommentsUi();
  const labels = useManuscriptLabels();
  const [scope, setScope] = useState<'scene' | 'all'>('scene');
  const [showResolved, setShowResolved] = useState(false);
  const all = useComments();
  const comments = (all.data ?? []).filter(
    (c) => (scope === 'all' || c.sceneId === sceneId) && (showResolved || !c.resolved),
  );
  const resolvedCount = (all.data ?? []).filter(
    (c) => c.resolved && (scope === 'all' || c.sceneId === sceneId),
  ).length;

  /** Show a comment's passage: open its scene if needed, then the editor scrolls to it. */
  const goTo = (c: Comment) => {
    setActive(c.id);
    if (c.sceneId !== sceneId) {
      useCommentsUi.setState({ reveal: c.id });
      openScene(c.sceneId);
    } else revealPassage(c.id);
  };

  // Group by scene when showing the whole manuscript.
  const groups: { sceneId: string; items: Comment[] }[] = [];
  for (const c of comments) {
    const g = groups.at(-1);
    if (g?.sceneId === c.sceneId) g.items.push(c);
    else groups.push({ sceneId: c.sceneId, items: [c] });
  }

  return (
    <div className="p-2">
      <div className="flex items-center justify-between gap-2 px-1 pb-2 max-sm:flex-wrap max-sm:gap-y-2">
        <Segmented
          label="Which comments"
          value={scope}
          onChange={setScope}
          options={[
            { value: 'scene', label: 'This scene' },
            { value: 'all', label: 'Whole manuscript' },
          ]}
        />
      </div>
      <label className="flex items-center gap-2 px-2 pb-2 text-xs text-muted">
        <input
          type="checkbox"
          checked={showResolved}
          onChange={(e) => setShowResolved(e.target.checked)}
        />
        Show resolved{resolvedCount ? ` (${resolvedCount})` : ''}
      </label>

      {draft && <DraftComment key={draft.id} />}

      {comments.length === 0 && !draft ? (
        <div className="px-3 py-6 text-center text-sm text-muted">
          <MessageSquare className="mx-auto mb-2 size-5" />
          {scope === 'scene' ? 'No comments in this scene.' : 'No comments yet.'}
          <p className="mt-1 text-xs">
            Select some text, then choose Comment (or press Ctrl+Alt+M) to leave yourself a note.
          </p>
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.sceneId} className="mb-2">
            {scope === 'all' && (
              <h3 className="px-2 pt-2 pb-1 text-xs font-medium text-muted">
                {labels.sceneWhere.get(g.sceneId)
                  ? `${labels.scene.get(g.sceneId)} · ${labels.sceneWhere.get(g.sceneId)}`
                  : 'Scene'}
              </h3>
            )}
            <ul className="space-y-1.5">
              {g.items.map((c) => (
                <li key={c.id}>
                  <CommentCard comment={c} active={c.id === activeId} onGoTo={() => goTo(c)} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

/** Scroll the open editor to a comment's passage and put the cursor at its start. */
export function revealPassage(id: string) {
  const editor = useCommentsUi.getState().editor;
  if (!editor) return false;
  const el = editor.view.dom.querySelector<HTMLElement>(`[data-comment-id="${CSS.escape(id)}"]`);
  if (!el) return false;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const pos = editor.view.posAtDOM(el, 0);
  editor.chain().setTextSelection(pos).run();
  return true;
}

function DraftComment() {
  const { draft, editor, setDraft } = useCommentsUi();
  const [body, setBody] = useState('');
  const create = useCommentMutation(commentsApi.create);
  if (!draft) return null;

  const cancel = () => {
    editor?.commands.unsetComment(draft.id);
    setDraft(null);
  };
  const save = () =>
    create.mutate(
      { ...draft, body: body.trim() },
      { onSuccess: () => setDraft(null), onError: toastError },
    );

  return (
    <div
      className="mb-3 rounded-card border border-accent bg-surface p-2.5"
      aria-label="New comment"
    >
      <blockquote className="mb-2 line-clamp-3 border-l-2 pl-2 text-sm text-muted italic">
        {draft.quote}
      </blockquote>
      <Textarea
        aria-label="Comment"
        autoFocus
        placeholder="Your note on this passage"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && body.trim()) save();
          if (e.key === 'Escape') cancel();
        }}
        className="text-sm"
      />
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="quiet" size="sm" onClick={cancel}>
          Cancel
        </Button>
        <Button size="sm" disabled={!body.trim() || create.isPending} onClick={save}>
          Comment
        </Button>
      </div>
    </div>
  );
}

function CommentCard({
  comment: c,
  active,
  onGoTo,
}: {
  comment: Comment;
  active: boolean;
  onGoTo: () => void;
}) {
  const { editor, sceneId } = useCommentsUi();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(c.body);
  const [confirming, setConfirming] = useState(false);
  const update = useCommentMutation(commentsApi.update);
  const remove = useCommentMutation(commentsApi.remove);

  const saveBody = () => {
    setEditing(false);
    if (body.trim() && body.trim() !== c.body)
      update.mutate({ id: c.id, body: body.trim() }, { onError: toastError });
    else setBody(c.body);
  };
  const del = () => {
    // Unmark the passage in the open editor first, so its next save doesn't bring it back.
    if (sceneId === c.sceneId) editor?.commands.unsetComment(c.id);
    remove.mutate(c.id, { onError: toastError });
  };

  return (
    <article
      aria-label={`Comment on “${c.quote.slice(0, 40)}”`}
      className={cn(
        'rounded-card border bg-surface p-2.5 text-sm',
        active && 'border-accent',
        c.resolved && 'opacity-70',
      )}
    >
      <button
        type="button"
        onClick={onGoTo}
        title="Show this passage"
        className="mb-1.5 block w-full text-left"
      >
        <span className="line-clamp-2 border-l-2 border-warning pl-2 text-muted italic hover:text-ink">
          {c.quote || 'The passage was deleted'}
        </span>
      </button>
      {editing ? (
        <Textarea
          aria-label="Edit comment"
          autoFocus
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onBlur={saveBody}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveBody();
            if (e.key === 'Escape') {
              setBody(c.body);
              setEditing(false);
            }
          }}
          className="text-sm"
        />
      ) : (
        <p
          className="cursor-text whitespace-pre-wrap"
          onDoubleClick={() => setEditing(true)}
          title="Double-click to edit"
        >
          {c.body}
        </p>
      )}
      <div className="mt-2 flex items-center gap-1 text-xs text-muted">
        <span className="mr-auto">
          {when(c.createdAt)}
          {c.resolved && ' · Resolved'}
        </span>
        {confirming ? (
          <>
            <span>Delete?</span>
            <Button variant="quiet" size="sm" onClick={() => setConfirming(false)}>
              Keep
            </Button>
            <Button variant="danger" size="sm" onClick={del}>
              Delete
            </Button>
          </>
        ) : (
          <>
            {!editing && (
              <Button variant="quiet" size="sm" onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            <Button
              variant="quiet"
              size="icon-sm"
              aria-label={c.resolved ? 'Reopen comment' : 'Resolve comment'}
              title={c.resolved ? 'Reopen' : 'Resolve'}
              onClick={() =>
                update.mutate({ id: c.id, resolved: !c.resolved }, { onError: toastError })
              }
            >
              {c.resolved ? <RotateCcw className="size-3.5" /> : <Check className="size-3.5" />}
            </Button>
            <Button
              variant="quiet"
              size="icon-sm"
              aria-label="Delete comment"
              title="Delete"
              onClick={() => setConfirming(true)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </>
        )}
      </div>
    </article>
  );
}
