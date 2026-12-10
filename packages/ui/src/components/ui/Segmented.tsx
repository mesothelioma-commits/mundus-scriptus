import { cn } from '@/lib/cn';

export function Segmented<T extends string>(props: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      className={cn(
        'inline-flex max-w-full overflow-x-auto rounded-control border bg-panel p-0.5 [scrollbar-width:none]',
        props.className,
      )}
    >
      {props.options.map((o) => {
        const active = o.value === props.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => props.onChange(o.value)}
            className={cn(
              'h-7 shrink-0 rounded-control px-3 text-sm whitespace-nowrap transition-colors touch:h-9 max-sm:px-2.5',
              active
                ? 'bg-surface font-medium text-ink shadow-[0_0_0_1px_var(--wb-line)]'
                : 'text-muted hover:text-ink',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
