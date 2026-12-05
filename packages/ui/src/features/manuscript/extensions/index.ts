import type { Extensions } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import TextAlign from '@tiptap/extension-text-align';
import Typography from '@tiptap/extension-typography';
import { FindReplace } from './findReplace';
import { ParagraphVariantExtension } from './paragraphVariant';
import { CommentMark } from '@/features/comments/commentMark';

/** The manuscript editor's base feature set. Codex referencing is added on top in the editor. */
export function baseExtensions(): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      // Novels don't need code; links would be confusing next to entry mentions.
      code: false,
      codeBlock: false,
      link: false,
    }),
    Placeholder.configure({ placeholder: 'Begin writing…' }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    // Curly quotes, em dashes and ellipses as you type.
    Typography,
    FindReplace,
    ParagraphVariantExtension,
    CommentMark,
  ];
}
