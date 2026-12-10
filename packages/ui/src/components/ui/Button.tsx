import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'border border-line-strong bg-surface text-ink hover:bg-bg',
  quiet: 'text-muted hover:bg-accent-soft hover:text-ink',
  danger: 'border border-danger text-danger hover:bg-danger hover:text-on-accent',
};

const sizes = {
  sm: 'h-7 gap-1.5 px-2.5 text-sm touch:h-9',
  md: 'h-9 gap-2 px-3.5 text-base touch:h-[var(--wb-touch-target)]',
  icon: 'size-8 justify-center touch:size-[var(--wb-touch-target)]',
  'icon-sm': 'size-6 justify-center touch:size-8',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: keyof typeof sizes;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center rounded-control font-medium whitespace-nowrap transition-colors',
        'disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    />
  );
});
