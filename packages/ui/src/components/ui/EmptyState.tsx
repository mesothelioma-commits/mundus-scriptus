import type { ReactNode } from 'react';

/** An empty screen is an invitation to act: say what goes here and offer the first step. */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-[26rem] flex-col items-center py-16 text-center">
      <h2 className="text-xl">{title}</h2>
      {children && <div className="mt-2 text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
