import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

export function Tag({
  children,
  tone = 'plain',
  onRemove,
}: {
  children: ReactNode;
  tone?: 'plain' | 'accent';
  onRemove?: () => void;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1 rounded-control px-2 text-sm',
        tone === 'accent' ? 'bg-accent-soft text-accent' : 'border text-muted',
      )}
    >
      {children}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${String(children)}`}
          className="-mr-1 hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      )}
    </span>
  );
}
