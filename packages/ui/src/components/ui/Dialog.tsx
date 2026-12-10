import type { ReactNode } from 'react';
import { Dialog as D } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useBackHandler } from '@/lib/back';
import { Button } from './Button';

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  width = 'w-[32rem]',
  dismissable = true,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: string;
  /** False: no close button, Escape or outside click; a footer button must be chosen. */
  dismissable?: boolean;
}) {
  useBackHandler(open && dismissable, () => onOpenChange(false));
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="dialog-overlay fixed inset-0 z-40 bg-ink/30" />
        <D.Content
          onEscapeKeyDown={dismissable ? undefined : (e) => e.preventDefault()}
          onPointerDownOutside={dismissable ? undefined : (e) => e.preventDefault()}
          // A dialog that interrupts typing must not put focus on a button: the next space
          // or Enter would press it. Focus the dialog itself; choosing takes a click or Tab.
          onOpenAutoFocus={
            dismissable
              ? undefined
              : (e) => {
                  e.preventDefault();
                  (e.currentTarget as HTMLElement | null)?.focus();
                }
          }
          className={cn(
            'dialog-content fixed z-50 flex flex-col border bg-raised shadow-pop',
            // Desktop and tablets: centred card.
            'sm:top-1/2 sm:left-1/2 sm:max-h-[85dvh] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-panel',
            width,
            // Phones: a sheet along the bottom, full width.
            'max-sm:inset-x-0 max-sm:bottom-0 max-sm:w-auto! max-sm:max-h-[var(--wb-sheet-max-height)] max-sm:rounded-t-sheet max-sm:border-x-0 max-sm:border-b-0 max-sm:safe-bottom',
            // Phones on their side: all the height there is.
            'short:max-h-[calc(100dvh-1rem)] max-sm:short:max-h-dvh',
          )}
        >
          <div className="flex items-start justify-between gap-4 px-6 pt-5 max-sm:px-4 max-sm:pt-4 short:pt-3">
            <div>
              <D.Title className="font-heading text-xl font-medium">{title}</D.Title>
              {description ? (
                <D.Description className="mt-1 text-sm text-muted">{description}</D.Description>
              ) : (
                <D.Description className="sr-only">{title}</D.Description>
              )}
            </div>
            {dismissable && (
              <D.Close asChild>
                <Button variant="quiet" size="icon" aria-label="Close">
                  <X className="size-4" />
                </Button>
              </D.Close>
            )}
          </div>
          {children && (
            <div className="min-h-0 overflow-y-auto overscroll-contain px-6 py-4 max-sm:px-4 short:py-2">
              {children}
            </div>
          )}
          {footer && (
            <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t px-6 py-3 max-sm:px-4 short:py-2">
              {footer}
            </div>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Ask before a destructive action. The confirm button names the action. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  pending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  pending?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      width="w-[26rem]"
      footer={
        <>
          <Button variant="quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
