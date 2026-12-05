import { useState } from 'react';
import { Tag } from '@/components/ui/Tag';
import { cn } from '@/lib/cn';

/** A list of short values (aliases, tags, list fields). Enter or comma adds; Backspace removes. */
export function TagInput({
  id,
  value,
  onChange,
  placeholder,
  className,
}: {
  id?: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  className?: string;
}) {
  const [text, setText] = useState('');
  const add = () => {
    const parts = text
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
      .filter((p) => !value.includes(p));
    if (parts.length) onChange([...value, ...parts]);
    setText('');
  };
  return (
    <div
      className={cn(
        'flex min-h-[calc(2.25rem*var(--wb-density))] flex-wrap items-center gap-1.5 rounded-control border border-line-strong bg-surface px-2 py-1',
        'focus-within:outline-2 focus-within:outline-focus',
        className,
      )}
    >
      {value.map((v) => (
        <Tag key={v} onRemove={() => onChange(value.filter((x) => x !== v))}>
          {v}
        </Tag>
      ))}
      <input
        id={id}
        value={text}
        placeholder={value.length ? '' : placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add();
          } else if (e.key === 'Backspace' && !text && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={add}
        className="min-w-[8rem] flex-1 bg-transparent py-0.5 outline-none placeholder:text-muted"
      />
    </div>
  );
}
