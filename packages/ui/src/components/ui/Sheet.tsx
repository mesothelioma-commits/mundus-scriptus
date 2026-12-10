import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Dialog as D } from 'radix-ui';
import { ArrowLeft, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useBackHandler } from '@/lib/back';
import { useLayout } from '@/lib/layout';
import { Button } from './Button';

export type SheetSide = 'bottom' | 'left' | 'right' | 'full';

/**
 * A panel that slides over the page on small screens: from the bottom (details, menus), from
 * the left (the binder, navigation), from the right, or covering everything (an entry opened
 * from a list). A bottom sheet becomes a right-hand one on a phone held sideways, where there
 * is no height to spare. Back, Escape, the scrim and a downward swipe on its handle close it.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  side = 'bottom',
  children,
  footer,
  actions,
  hideHeader,
  className,
  bodyClassName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  side?: SheetSide;
  children?: ReactNode;
  footer?: ReactNode;
  /** Buttons beside the title. */
  actions?: ReactNode;
  /** Keep the title for screen readers only (the content has its own heading). */
  hideHeader?: boolean;
  className?: string;
  bodyClassName?: string;
}) {
  const { short } = useLayout();
  const placed: SheetSide = side === 'bottom' && short ? 'right' : side;
  useBackHandler(open, () => onOpenChange(false));

  // Swipe the handle down to close a bottom sheet.
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const onHandleDown = (e: PointerEvent<HTMLDivElement>) => {
    start.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHandleMove = (e: PointerEvent<HTMLDivElement>) => {
    if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current));
  };
  const onHandleUp = () => {
    if (start.current === null) return;
    start.current = null;
    if (drag > 80) onOpenChange(false);
    setDrag(0);
  };

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="dialog-overlay fixed inset-0 z-40 bg-ink/30" />
        <D.Content
          data-side={placed}
          style={drag ? { transform: `translateY(${drag}px)` } : undefined}
          className={cn(
            'sheet-content fixed z-50 flex flex-col bg-raised shadow-pop outline-none',
            placed === 'bottom' &&
              'inset-x-0 bottom-0 max-h-[var(--wb-sheet-max-height)] rounded-t-sheet border-t safe-bottom safe-x',
            placed === 'left' &&
              'inset-y-0 left-0 w-drawer max-w-full border-r safe-top safe-bottom safe-left',
            placed === 'right' &&
              'inset-y-0 right-0 w-[min(26rem,92vw)] border-l safe-top safe-bottom safe-x',
            placed === 'full' && 'inset-0 bg-bg safe-top safe-bottom safe-x',
            className,
          )}
        >
          {placed === 'bottom' && (
            <div
              className="flex shrink-0 cursor-grab touch-none justify-center pt-2 pb-1"
              onPointerDown={onHandleDown}
              onPointerMove={onHandleMove}
              onPointerUp={onHandleUp}
              onPointerCancel={onHandleUp}
              aria-hidden
            >
              <span className="h-1 w-10 rounded-full bg-line-strong" />
            </div>
          )}
          {hideHeader ? (
            <>
              <D.Title className="sr-only">{title}</D.Title>
              <D.Description className="sr-only">{description ?? title}</D.Description>
            </>
          ) : (
            <div
              className={cn(
                'flex shrink-0 items-center gap-2 border-b px-2',
                placed === 'full' ? 'h-[var(--wb-appbar-height)]' : 'min-h-12 py-1',
              )}
            >
              {placed === 'full' ? (
                <D.Close asChild>
                  <Button variant="quiet" size="icon" aria-label="Back">
                    <ArrowLeft className="size-5" />
                  </Button>
                </D.Close>
              ) : (
                <span className="w-2" />
              )}
              <div className="min-w-0 flex-1">
                <D.Title className="truncate font-heading text-lg font-medium">{title}</D.Title>
                {description ? (
                  <D.Description className="truncate text-xs text-muted">
                    {description}
                  </D.Description>
                ) : (
                  <D.Description className="sr-only">{title}</D.Description>
                )}
              </div>
              {actions}
              {placed !== 'full' && (
                <D.Close asChild>
                  <Button variant="quiet" size="icon" aria-label="Close">
                    <X className="size-4" />
                  </Button>
                </D.Close>
              )}
            </div>
          )}
          <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain', bodyClassName)}>
            {children}
          </div>
          {footer && (
            <div className="flex shrink-0 justify-end gap-2 border-t px-4 py-3">{footer}</div>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
