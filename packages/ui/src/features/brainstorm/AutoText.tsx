import { useEffect, useRef, useState } from 'react';
import { Input, Textarea } from '@/components/ui/Field';

/**
 * A text box that saves itself: shortly after typing stops, and when it loses focus. Shows
 * changes made elsewhere unless the writer is in the middle of typing here.
 */
export function AutoText({
  value,
  onSave,
  multiline = true,
  delay = 600,
  ...rest
}: {
  value: string;
  onSave: (v: string) => void;
  multiline?: boolean;
  delay?: number;
  id?: string;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(value);
  const [shown, setShown] = useState(value);
  const [typing, setTyping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  });

  if (value !== shown) {
    setShown(value);
    if (!typing) setText(value);
  }

  const flush = (v: string) => {
    clearTimeout(timer.current);
    setTyping(false);
    if (v !== value) save.current(v);
  };
  // Save what was typed if the box goes away mid-pause.
  const latest = useRef({ text, value, typing });
  useEffect(() => {
    latest.current = { text, value, typing };
  });
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (latest.current.typing && latest.current.text !== latest.current.value)
        save.current(latest.current.text);
    },
    [],
  );

  const change = (v: string) => {
    setText(v);
    setTyping(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flush(v), delay);
  };

  return multiline ? (
    <Textarea
      {...rest}
      value={text}
      onChange={(e) => change(e.target.value)}
      onBlur={() => flush(text)}
    />
  ) : (
    <Input
      {...rest}
      value={text}
      onChange={(e) => change(e.target.value)}
      onBlur={() => flush(text)}
    />
  );
}
