import { useEditorState, type Editor } from '@tiptap/react';
import { Check, ChevronDown } from 'lucide-react';
import {
  BOOK_LAYOUTS,
  isParagraphVariant,
  PARAGRAPH_VARIANTS,
  type BookLayout,
  type ParagraphVariant,
} from '@wb/core/shared';
import { useUi, type EditorWidth } from '@/app/store';
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/Menu';

type StyleKey = 'body' | 'h1' | 'h2' | 'h3' | 'quote' | ParagraphVariant;

const STYLES: { key: StyleKey; label: string; hint?: string }[] = [
  { key: 'body', label: 'Body text' },
  {
    key: 'no-indent',
    label: PARAGRAPH_VARIANTS['no-indent'],
    hint: 'Flush left, no first-line indent',
  },
  { key: 'opening', label: PARAGRAPH_VARIANTS.opening, hint: 'First line in small capitals' },
  { key: 'h1', label: 'Heading' },
  { key: 'h2', label: 'Subheading' },
  { key: 'h3', label: 'Minor heading' },
  { key: 'quote', label: 'Block quote' },
  { key: 'epigraph', label: PARAGRAPH_VARIANTS.epigraph, hint: 'Indented italics' },
  { key: 'letter', label: PARAGRAPH_VARIANTS.letter, hint: 'Indented both sides' },
  { key: 'verse', label: PARAGRAPH_VARIANTS.verse, hint: 'Indented, lines kept as typed' },
  {
    key: 'attribution',
    label: PARAGRAPH_VARIANTS.attribution,
    hint: 'Right-aligned, for a source',
  },
];

const WIDTHS: { value: EditorWidth; label: string }[] = [
  { value: 'full', label: 'Fill the window' },
  { value: 'wide', label: 'Wide' },
  { value: 'book', label: 'Book page (line width from Appearance)' },
];

const check = (on: boolean) => (on ? <Check className="size-4 text-accent" /> : <span />);

/**
 * One menu for formatting: styles for the selected text, and the layout of the whole
 * writing space (set per book), plus how wide the page is.
 */
export function FormatMenu({
  editor,
  layout,
  onLayout,
}: {
  editor: Editor;
  layout: BookLayout;
  onLayout: (l: BookLayout) => void;
}) {
  const { editorWidth, setEditorWidth } = useUi();
  const current = useEditorState({
    editor,
    selector: ({ editor: e }): StyleKey => {
      for (const level of [1, 2, 3] as const)
        if (e.isActive('heading', { level })) return `h${level}`;
      if (e.isActive('blockquote')) return 'quote';
      const v: unknown = e.getAttributes('paragraph').variant;
      return isParagraphVariant(v) ? v : 'body';
    },
  });

  const apply = (key: StyleKey) => {
    let c = editor.chain().focus();
    if (key !== 'quote' && editor.isActive('blockquote')) c = c.lift('blockquote');
    if (key === 'h1' || key === 'h2' || key === 'h3') {
      c.setHeading({ level: Number(key.slice(1)) as 1 | 2 | 3 }).run();
    } else if (key === 'quote') {
      c.setParagraph().setParagraphVariant(null).setBlockquote().run();
    } else {
      c.setParagraph()
        .setParagraphVariant(key === 'body' ? null : key)
        .run();
    }
  };

  const clear = () =>
    editor
      .chain()
      .focus()
      // Not unsetAllMarks: that would drop comments along with bold and italics.
      .unsetMark('bold')
      .unsetMark('italic')
      .unsetMark('underline')
      .unsetMark('strike')
      .clearNodes()
      .setParagraphVariant(null)
      .unsetTextAlign()
      .run();

  const label = STYLES.find((s) => s.key === current)?.label ?? 'Body text';

  return (
    <Menu
      trigger={
        <button
          type="button"
          aria-label={`Format: ${label}`}
          onMouseDown={(e) => e.preventDefault()}
          className="mr-1 flex h-7 min-w-[8rem] items-center justify-between gap-2 rounded-control border bg-surface px-2 text-sm hover:border-line-strong"
        >
          <span className="truncate">{label}</span>
          <ChevronDown className="size-3.5 text-muted" />
        </button>
      }
    >
      <div className="max-h-[70vh] w-[21rem] overflow-y-auto">
        <MenuLabel>Selected text</MenuLabel>
        {STYLES.map((s) => (
          <MenuItem key={s.key} icon={check(current === s.key)} onSelect={() => apply(s.key)}>
            <span className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
              <span className="shrink-0">{s.label}</span>
              {s.hint && <span className="truncate text-xs text-muted">{s.hint}</span>}
            </span>
          </MenuItem>
        ))}
        <MenuItem icon={<span />} onSelect={() => editor.chain().focus().setHorizontalRule().run()}>
          Insert scene break
        </MenuItem>
        <MenuItem icon={<span />} onSelect={clear}>
          Clear formatting
        </MenuItem>
        <MenuSeparator />
        <MenuLabel>Writing space (whole book)</MenuLabel>
        {(Object.keys(BOOK_LAYOUTS) as BookLayout[]).map((l) => (
          <MenuItem key={l} icon={check(layout === l)} onSelect={() => onLayout(l)}>
            <span className="min-w-0">
              <span className="block">{BOOK_LAYOUTS[l].label}</span>
              <span className="block truncate text-xs text-muted">{BOOK_LAYOUTS[l].help}</span>
            </span>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuLabel>Page width</MenuLabel>
        {WIDTHS.map((w) => (
          <MenuItem
            key={w.value}
            icon={check(editorWidth === w.value)}
            onSelect={() => setEditorWidth(w.value)}
          >
            {w.label}
          </MenuItem>
        ))}
      </div>
    </Menu>
  );
}
