import type { EntryShape } from '@wb/core/shared';
import { cn } from '@/lib/cn';

/** First letters of up to two words: "Ysolde Varr" -> "YV". */
export function initialsOf(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
  return words
    .slice(0, 2)
    .map((w) => [...w][0]!.toUpperCase())
    .join('');
}

const CLIP: Partial<Record<EntryShape, string>> = {
  hexagon: 'polygon(25% 4%, 75% 4%, 100% 50%, 75% 96%, 25% 96%, 0 50%)',
  shield: 'polygon(0 0, 100% 0, 100% 58%, 50% 100%, 0 58%)',
  star: 'polygon(50% 0, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)',
};

/**
 * An entry's picture or monogram. The shape encodes the entry type: characters are round,
 * places square, and so on, so types are recognizable at a glance.
 */
export function Portrait({
  shape,
  name,
  image,
  size = 'var(--wb-card-image)',
  className,
}: {
  shape: EntryShape;
  name: string;
  image?: string | null;
  size?: string;
  className?: string;
}) {
  const face = image ? (
    <img src={image} alt="" className="size-full object-cover" />
  ) : (
    <span className="font-heading" style={{ fontSize: `calc(${size} * 0.36)` }}>
      {initialsOf(name)}
    </span>
  );
  const base =
    'flex shrink-0 items-center justify-center overflow-hidden bg-accent-soft text-accent';

  if (shape === 'diamond') {
    return (
      <span
        className={cn('flex shrink-0 items-center justify-center', className)}
        style={{ width: size, height: size }}
        aria-hidden
      >
        <span className={cn(base, 'size-[71%] rotate-45 rounded-control')}>
          <span className="flex size-[141%] shrink-0 -rotate-45 items-center justify-center">
            {face}
          </span>
        </span>
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        base,
        shape === 'circle' ? 'rounded-full' : shape === 'square' ? 'rounded-control' : '',
        className,
      )}
      style={{ width: size, height: size, clipPath: CLIP[shape] }}
    >
      {face}
    </span>
  );
}
