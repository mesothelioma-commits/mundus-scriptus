import { Mark, mergeAttributes } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    comment: {
      /** Mark the selected text as belonging to a comment. */
      setComment: (commentId: string) => ReturnType;
      /** Remove one comment's mark wherever it is in the scene. */
      unsetComment: (commentId: string) => ReturnType;
    };
  }
}

/**
 * The passage a comment is about. The mark only carries the comment's id: the comment itself
 * lives in the database, and the editor highlights only comments that exist and are open.
 * Exports ignore the mark, so comments never reach a reader.
 */
export const CommentMark = Mark.create({
  name: 'comment',
  // Typing at the edge of a commented passage doesn't extend it.
  inclusive: false,
  // Comments may overlap.
  excludes: '',

  addAttributes() {
    return {
      commentId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-comment-id'),
        renderHTML: (attrs) => ({ 'data-comment-id': attrs.commentId as string }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-comment-id]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'comment-mark' }), 0];
  },

  addCommands() {
    return {
      setComment:
        (commentId) =>
        ({ commands }) =>
          commands.setMark(this.name, { commentId }),
      unsetComment:
        (commentId) =>
        ({ tr, state, dispatch }) => {
          const type = state.schema.marks[this.name]!;
          let found = false;
          state.doc.descendants((node, pos) => {
            for (const m of node.marks) {
              if (m.type === type && m.attrs.commentId === commentId) {
                tr.removeMark(pos, pos + node.nodeSize, m);
                found = true;
              }
            }
          });
          if (found && dispatch) dispatch(tr);
          return found;
        },
    };
  },
});
