import { Extension } from '@tiptap/core';
import { isParagraphVariant, type ParagraphVariant } from '@wb/core/shared';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    paragraphVariant: {
      /** Give the selected paragraphs a style (epigraph, letter, verse…), or null for body text. */
      setParagraphVariant: (variant: ParagraphVariant | null) => ReturnType;
    };
  }
}

/**
 * Paragraph styles a novel needs beyond body text: a flush-left paragraph, a chapter opening
 * in small capitals, an epigraph, a letter or document, verse, an attribution. Stored on the
 * paragraph as `variant` and carried into every export.
 */
export const ParagraphVariantExtension = Extension.create({
  name: 'paragraphVariant',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph'],
        attributes: {
          variant: {
            default: null,
            parseHTML: (el) => {
              const v = el.getAttribute('data-variant');
              return isParagraphVariant(v) ? v : null;
            },
            renderHTML: (attrs) =>
              isParagraphVariant(attrs.variant) ? { 'data-variant': attrs.variant } : {},
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setParagraphVariant:
        (variant) =>
        ({ commands }) =>
          commands.updateAttributes('paragraph', { variant }),
    };
  },
});
