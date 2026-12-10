import { useState, type ReactNode } from 'react';
import { useEditorState, type Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Italic,
  List,
  ListOrdered,
  MessageSquarePlus,
  Quote,
  Redo2,
  ScanText,
  Search,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react';
import { DropdownMenu as M, Tooltip } from 'radix-ui';
import { cn } from '@/lib/cn';
import { useUi } from '@/app/store';
import type { BookLayout } from '@wb/core/shared';
import { FormatMenu } from './FormatMenu';
import { HighlightSettings } from '@/features/reference/HighlightSettings';

const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
const mod = isMac ? '⌘' : 'Ctrl';

export function Toolbar({
  editor,
  onFind,
  onComment,
  layout,
  onLayout,
  leading,
}: {
  editor: Editor;
  onFind: () => void;
  onComment: () => void;
  layout: BookLayout;
  onLayout: (l: BookLayout) => void;
  /** Placed first (on small screens: the button that opens the binder). */
  leading?: ReactNode;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      align:
        (['left', 'center', 'right', 'justify'] as const).find((a) =>
          e.isActive({ textAlign: a }),
        ) ?? 'left',
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();

  return (
    // Phones: one row that scrolls sideways, so the page keeps its height.
    <div
      role="toolbar"
      aria-label="Formatting"
      data-scroll-x
      className="flex items-center gap-0.5 max-lg:-mx-1 max-lg:flex-nowrap max-lg:overflow-x-auto max-lg:px-1 max-lg:[scrollbar-width:none] lg:flex-wrap"
    >
      {leading}
      <FormatMenu editor={editor} layout={layout} onLayout={onLayout} />
      <Tool
        label="Bold"
        keys={`${mod}+B`}
        active={s.bold}
        onClick={() => chain().toggleBold().run()}
      >
        <Bold />
      </Tool>
      <Tool
        label="Italic"
        keys={`${mod}+I`}
        active={s.italic}
        onClick={() => chain().toggleItalic().run()}
      >
        <Italic />
      </Tool>
      <Tool
        label="Underline"
        keys={`${mod}+U`}
        active={s.underline}
        onClick={() => chain().toggleUnderline().run()}
      >
        <Underline />
      </Tool>
      <Tool
        label="Strikethrough"
        keys={`${mod}+Shift+S`}
        active={s.strike}
        onClick={() => chain().toggleStrike().run()}
      >
        <Strikethrough />
      </Tool>
      <Divider />
      <Tool
        label="Bulleted list"
        active={s.bullet}
        onClick={() => chain().toggleBulletList().run()}
      >
        <List />
      </Tool>
      <Tool
        label="Numbered list"
        active={s.ordered}
        onClick={() => chain().toggleOrderedList().run()}
      >
        <ListOrdered />
      </Tool>
      <Tool label="Quote" active={s.quote} onClick={() => chain().toggleBlockquote().run()}>
        <Quote />
      </Tool>
      <Tool label="Scene break" onClick={() => chain().setHorizontalRule().run()}>
        <span className="font-heading text-md leading-none">⁂</span>
      </Tool>
      <Divider />
      <Tool
        label="Align left"
        active={s.align === 'left'}
        onClick={() => chain().setTextAlign('left').run()}
      >
        <AlignLeft />
      </Tool>
      <Tool
        label="Center"
        active={s.align === 'center'}
        onClick={() => chain().setTextAlign('center').run()}
      >
        <AlignCenter />
      </Tool>
      <Tool
        label="Align right"
        active={s.align === 'right'}
        onClick={() => chain().setTextAlign('right').run()}
      >
        <AlignRight />
      </Tool>
      <Tool
        label="Justify"
        active={s.align === 'justify'}
        onClick={() => chain().setTextAlign('justify').run()}
      >
        <AlignJustify />
      </Tool>
      <Divider />
      <Tool
        label="Undo"
        keys={`${mod}+Z`}
        disabled={!s.canUndo}
        onClick={() => chain().undo().run()}
      >
        <Undo2 />
      </Tool>
      <Tool
        label="Redo"
        keys={`${mod}+Shift+Z`}
        disabled={!s.canRedo}
        onClick={() => chain().redo().run()}
      >
        <Redo2 />
      </Tool>
      <HighlightMenu />
      <Tool label="Comment on the selection" keys={`${mod}+Alt+M`} onClick={onComment}>
        <MessageSquarePlus />
      </Tool>
      <Tool label="Find and replace" keys={`${mod}+F`} onClick={onFind}>
        <Search />
      </Tool>
    </div>
  );
}

/** Name highlighting: switch underlines on or off, or open the colors and exceptions. */
function HighlightMenu() {
  const { detectNames, setDetectNames } = useUi();
  const [settings, setSettings] = useState(false);
  const item =
    'flex min-h-8 cursor-default items-center gap-2 rounded-control px-2 py-1 text-base text-ink outline-none select-none data-[highlighted]:bg-accent-soft';
  return (
    <>
      <M.Root>
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <M.Trigger asChild>
              <button
                type="button"
                aria-label="Name highlighting"
                onMouseDown={(e) => e.preventDefault()}
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-control transition-colors [&_svg]:size-4 touch:size-10 touch:[&_svg]:size-5',
                  detectNames
                    ? 'bg-accent-soft text-accent'
                    : 'text-muted hover:bg-bg hover:text-ink',
                )}
              >
                <ScanText />
              </button>
            </M.Trigger>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content
              sideOffset={6}
              className="z-50 rounded-control bg-ink px-2 py-1 text-xs text-bg"
            >
              Name highlighting
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
        <M.Portal>
          <M.Content
            align="start"
            sideOffset={4}
            onCloseAutoFocus={(e) => e.preventDefault()}
            className="popover-content z-50 min-w-[14rem] rounded-card border bg-raised p-1 shadow-pop"
          >
            <M.CheckboxItem
              checked={detectNames}
              onCheckedChange={(on) => setDetectNames(on === true)}
              className={item}
            >
              <span className="flex size-4 items-center justify-center text-accent">
                <M.ItemIndicator>
                  <Check className="size-4" />
                </M.ItemIndicator>
              </span>
              Underline known names
            </M.CheckboxItem>
            <M.Item onSelect={() => setSettings(true)} className={item}>
              <span className="size-4" />
              Colors and exceptions…
            </M.Item>
          </M.Content>
        </M.Portal>
      </M.Root>
      <HighlightSettings open={settings} onOpenChange={setSettings} />
    </>
  );
}

function Divider() {
  return <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-line" />;
}

function Tool({
  label,
  keys,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  keys?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={active}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClick}
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-control transition-colors [&_svg]:size-4 touch:size-10 touch:[&_svg]:size-5',
            active ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-bg hover:text-ink',
            'disabled:opacity-40',
          )}
        >
          {children}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className="z-50 rounded-control bg-ink px-2 py-1 text-xs text-bg"
        >
          {label}
          {keys && <span className="ml-2 opacity-70">{keys}</span>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
