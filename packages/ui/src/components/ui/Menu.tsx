import { createContext, useContext, type ReactNode } from 'react';
import { ContextMenu as C, DropdownMenu as M, Popover as P } from 'radix-ui';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useLayout } from '@/lib/layout';

/** Context-menu items also serve the touch "⋯" button's dropdown, which needs other parts. */
const InDropdown = createContext(false);

const panel =
  'popover-content z-50 min-w-[11rem] max-w-[calc(100vw-1rem)] max-h-[var(--radix-popper-available-height,80dvh)] overflow-y-auto rounded-card border bg-raised p-1 shadow-pop';

export function Menu({
  trigger,
  children,
  align = 'start',
  onOpenChange,
}: {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
  /** Told when the menu opens and closes, e.g. to keep a hover-only trigger on screen. */
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <M.Root onOpenChange={onOpenChange}>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align={align} sideOffset={4} className={panel}>
          {children}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}

export function MenuItem({
  children,
  onSelect,
  danger,
  icon,
  disabled,
}: {
  children: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  icon?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <M.Item
      onSelect={onSelect}
      disabled={disabled}
      className={cn(
        'flex min-h-8 touch:min-h-[var(--wb-touch-target)] cursor-default items-center gap-2 rounded-control px-2 py-1 text-base outline-none select-none',
        'data-[disabled]:opacity-50 data-[highlighted]:bg-accent-soft',
        danger ? 'text-danger' : 'text-ink',
      )}
    >
      {icon && (
        <span className="flex size-4 shrink-0 items-center justify-center text-muted">{icon}</span>
      )}
      {children}
    </M.Item>
  );
}

const itemClass = (danger?: boolean) =>
  cn(
    'flex min-h-8 touch:min-h-[var(--wb-touch-target)] cursor-default items-center gap-2 rounded-control px-2 py-1 text-base outline-none select-none',
    'data-[disabled]:opacity-50 data-[highlighted]:bg-accent-soft',
    danger ? 'text-danger' : 'text-ink',
  );

/**
 * A menu opened by right-clicking (or the context-menu key, or a long press) on its child.
 * With `touchLabel`, touch screens also get a visible "⋯" button in the child's top-right
 * corner (the child's container must be `relative`), since nothing hints at a long press.
 */
export function ContextMenu({
  children,
  menu,
  touchLabel,
}: {
  children: ReactNode;
  menu: ReactNode;
  touchLabel?: string;
}) {
  const { touch } = useLayout();
  return (
    <>
      <C.Root>
        <C.Trigger asChild>{children}</C.Trigger>
        <C.Portal>
          <C.Content className={panel}>{menu}</C.Content>
        </C.Portal>
      </C.Root>
      {touchLabel && touch && (
        <M.Root>
          <M.Trigger asChild>
            <button
              type="button"
              aria-label={touchLabel}
              className="absolute top-1 right-1 z-10 flex size-[var(--wb-touch-target)] items-center justify-center rounded-full text-muted"
            >
              <MoreHorizontal className="size-5" />
            </button>
          </M.Trigger>
          <M.Portal>
            <M.Content align="end" sideOffset={4} className={panel}>
              <InDropdown.Provider value>{menu}</InDropdown.Provider>
            </M.Content>
          </M.Portal>
        </M.Root>
      )}
    </>
  );
}

export function ContextMenuItem({
  children,
  onSelect,
  danger,
  icon,
}: {
  children: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  icon?: ReactNode;
}) {
  const dropdown = useContext(InDropdown);
  const Item = dropdown ? M.Item : C.Item;
  return (
    <Item onSelect={onSelect} className={itemClass(danger)}>
      {icon && (
        <span className="flex size-4 shrink-0 items-center justify-center text-muted">{icon}</span>
      )}
      {children}
    </Item>
  );
}

export function ContextMenuSeparator() {
  const dropdown = useContext(InDropdown);
  const Sep = dropdown ? M.Separator : C.Separator;
  return <Sep className="my-1 h-px bg-line" />;
}

export function MenuSeparator() {
  return <M.Separator className="my-1 h-px bg-line" />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <M.Label className="px-2 pt-1.5 pb-1 text-xs text-muted">{children}</M.Label>;
}

export function Popover({
  trigger,
  children,
  open,
  onOpenChange,
  align = 'start',
  className,
}: {
  trigger: ReactNode;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: 'start' | 'center' | 'end';
  className?: string;
}) {
  return (
    <P.Root open={open} onOpenChange={onOpenChange}>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal>
        <P.Content align={align} sideOffset={6} className={cn(panel, 'p-3', className)}>
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
