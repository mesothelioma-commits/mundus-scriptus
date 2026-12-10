import { useState, type CSSProperties, type ReactNode } from 'react';
import { List as ListIcon, PanelRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useLayout, type Layout } from '@/lib/layout';
import { Button } from './Button';
import { Sheet, type SheetSide } from './Sheet';

/** Whether a side pane sits beside the main view (true) or opens over it as a sheet. */
export function paneFits(l: Layout, { onMedium = false } = {}): boolean {
  if (l.size === 'expanded' || l.fold) return true;
  return l.size === 'medium' && onMedium && !l.short;
}

/**
 * A details pane beside a tool's canvas or list. On the desktop layout it is the fixed column
 * it always was (`className` carries its width and borders). On a foldable it fills the second
 * screen. On phones and narrow windows it opens as a sheet: either when `open` turns true
 * (something was selected), or from a button it shows itself when the caller leaves `open` out.
 */
export function SidePane({
  title,
  className,
  children,
  open,
  onOpenChange,
  side = 'bottom',
  onMedium,
  triggerLabel,
  as: Tag = 'aside',
  ariaLabel,
  style,
  ownHeader,
}: {
  title: string;
  className?: string;
  children: ReactNode;
  /** Controlled: shown as a sheet while true (e.g. while something is selected). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  side?: SheetSide;
  /** Also keep it as a column on medium screens (it's narrow enough). */
  onMedium?: boolean;
  /** Label of the button that opens an uncontrolled pane on small screens. */
  triggerLabel?: string;
  as?: 'aside' | 'div' | 'section';
  ariaLabel?: string;
  style?: CSSProperties;
  /** The pane has its own title and close button: the sheet shows just its handle. */
  ownHeader?: boolean;
}) {
  const layout = useLayout();
  const [own, setOwn] = useState(false);

  if (paneFits(layout, { onMedium })) {
    const foldStyle: CSSProperties | undefined =
      layout.fold && layout.size !== 'expanded'
        ? { width: `calc(100vw - ${layout.fold.end}px)`, maxWidth: 'none' }
        : undefined;
    return (
      <Tag aria-label={ariaLabel} className={className} style={{ ...style, ...foldStyle }}>
        {children}
      </Tag>
    );
  }

  const controlled = open !== undefined;
  const isOpen = controlled ? open : own;
  const setOpen = (v: boolean) => (controlled ? onOpenChange?.(v) : setOwn(v));

  return (
    <>
      {!controlled && (
        <Button
          variant="secondary"
          size="md"
          onClick={() => setOwn(true)}
          className="fixed right-4 bottom-[calc(var(--wb-tabbar-height)+1rem+env(safe-area-inset-bottom))] z-30 shadow-pop md:bottom-[calc(1rem+env(safe-area-inset-bottom))]"
        >
          <PanelRight className="size-4" />
          {triggerLabel ?? title}
        </Button>
      )}
      <Sheet open={isOpen} onOpenChange={setOpen} title={title} side={side} hideHeader={ownHeader}>
        {/* Same layout classes as the column, minus its fixed width and edge. */}
        <Tag
          aria-label={ariaLabel}
          className={cn(
            className,
            'w-full! max-w-none! min-w-0! shrink! border-0! overflow-visible!',
          )}
        >
          {children}
        </Tag>
      </Sheet>
    </>
  );
}

/**
 * A list beside its detail (characters, scenes, families). On the desktop layout it is the
 * fixed column it always was. Below that, a bar across the top names what is open and slides
 * the list in from the left; choosing something in the list closes it again.
 */
export function ListPane({
  label,
  current,
  className,
  children,
  as: Tag = 'aside',
  ariaLabel,
}: {
  /** What the list holds, e.g. "Characters". */
  label: string;
  /** What is open now, shown on the bar. */
  current?: ReactNode;
  className?: string;
  children: ReactNode;
  as?: 'aside' | 'nav' | 'div';
  ariaLabel?: string;
}) {
  const layout = useLayout();
  const [open, setOpen] = useState(false);
  if (layout.size === 'expanded') {
    return (
      <Tag aria-label={ariaLabel} className={className}>
        {children}
      </Tag>
    );
  }
  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b bg-surface px-2 py-1.5">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setOpen(true)}
          aria-label={`${label}: show the list`}
          className="min-w-0 max-w-full"
        >
          <ListIcon className="size-4" />
          <span className="text-muted">{label}</span>
          {current && <span className="min-w-0 truncate font-medium">{current}</span>}
        </Button>
      </div>
      <Sheet open={open} onOpenChange={setOpen} title={label} side="left">
        <Tag
          aria-label={ariaLabel}
          onClick={(e) => {
            const b = (e.target as HTMLElement).closest('button, a');
            if (b && !b.hasAttribute('aria-haspopup') && !b.hasAttribute('aria-expanded'))
              setOpen(false);
          }}
          className={cn(className, 'h-auto! w-full! max-w-none! shrink! border-0!')}
        >
          {children}
        </Tag>
      </Sheet>
    </>
  );
}
