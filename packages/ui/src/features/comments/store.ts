import type { Editor } from '@tiptap/core';
import { create } from 'zustand';
import { toast } from '@/components/ui/Toast';
import { useUi } from '@/app/store';

interface Draft {
  id: string;
  sceneId: string;
  quote: string;
}

interface CommentsUi {
  /** The open scene's editor, so the panel can mark, unmark and find passages. */
  editor: Editor | null;
  sceneId: string | null;
  /** The comment being looked at: highlighted in the text and in the list. */
  activeId: string | null;
  /** A comment being written: its passage is already marked. */
  draft: Draft | null;
  /** A comment to scroll to once its scene's editor is ready. */
  reveal: string | null;
  attach: (editor: Editor, sceneId: string) => void;
  detach: (editor: Editor) => void;
  setActive: (id: string | null) => void;
  setDraft: (d: Draft | null) => void;
}

export const useCommentsUi = create<CommentsUi>()((set, get) => ({
  editor: null,
  sceneId: null,
  activeId: null,
  draft: null,
  reveal: null,
  attach: (editor, sceneId) => set({ editor, sceneId }),
  detach: (editor) => {
    if (get().editor !== editor) return;
    // An unsaved comment can't outlive its editor: its mark would point at nothing.
    set({ editor: null, sceneId: null, draft: null });
  },
  setActive: (activeId) => set({ activeId }),
  setDraft: (draft) => set({ draft }),
}));

/** Open the comments panel beside the manuscript. */
export function showComments() {
  const ui = useUi.getState();
  ui.setPanelTab('comments');
  if (!ui.panelOpen) ui.togglePanel();
}

/** Start a comment on the selected text: mark it, then write the comment in the panel. */
export function startComment(editor: Editor, sceneId: string) {
  const { from, to, empty } = editor.state.selection;
  const quote = editor.state.doc.textBetween(from, to, ' ').trim();
  if (empty || !quote) {
    toast('Select the text you want to comment on first.');
    return;
  }
  const state = useCommentsUi.getState();
  // One draft at a time: an abandoned one gives up its mark.
  if (state.draft) editor.commands.unsetComment(state.draft.id);
  const id = crypto.randomUUID();
  editor.chain().focus().setComment(id).run();
  useCommentsUi.setState({
    draft: { id, sceneId, quote: quote.slice(0, 2000) },
    activeId: id,
  });
  showComments();
}
