import { useEffect, useRef, useState } from 'react';
import { useEditorState, type Editor } from '@tiptap/react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { findKey } from './extensions/findReplace';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';

export function FindBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [query, setQuery] = useState(() => {
    const { from, to } = editor.state.selection;
    return from !== to ? editor.state.doc.textBetween(from, to).slice(0, 100) : '';
  });
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const find = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const s = findKey.getState(e.state);
      return { count: s?.matches.length ?? 0, current: s?.current ?? 0 };
    },
  });

  useEffect(() => {
    editor.commands.setFind(query, caseSensitive);
  }, [editor, query, caseSensitive]);

  useEffect(() => {
    input.current?.select();
    return () => {
      if (!editor.isDestroyed) editor.commands.clearFind();
    };
  }, [editor]);

  const close = () => {
    onClose();
    editor.commands.focus();
  };

  return (
    <div
      role="search"
      className="flex flex-wrap items-center gap-2 border-b bg-surface px-4 py-2"
      onKeyDown={(e) => e.key === 'Escape' && close()}
    >
      <Input
        ref={input}
        aria-label="Find"
        placeholder="Find"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (e.shiftKey) editor.commands.findPrev();
            else editor.commands.findNext();
          }
        }}
        className="h-8 w-[14rem] max-sm:w-auto max-sm:min-w-0 max-sm:flex-1 max-sm:basis-[60%]"
      />
      <span className="w-[5rem] text-xs text-muted tabular-nums" aria-live="polite">
        {query ? (find.count ? `${find.current + 1} of ${find.count}` : 'No matches') : ''}
      </span>
      <Button
        variant="quiet"
        size="icon-sm"
        aria-label="Previous match"
        onClick={() => editor.commands.findPrev()}
      >
        <ChevronUp className="size-4" />
      </Button>
      <Button
        variant="quiet"
        size="icon-sm"
        aria-label="Next match"
        onClick={() => editor.commands.findNext()}
      >
        <ChevronDown className="size-4" />
      </Button>
      <label className="flex items-center gap-1.5 text-sm text-muted">
        <input
          type="checkbox"
          checked={caseSensitive}
          onChange={(e) => setCaseSensitive(e.target.checked)}
        />
        Match case
      </label>
      <span aria-hidden className="mx-1 h-5 w-px bg-line max-sm:hidden" />
      <Input
        aria-label="Replace with"
        placeholder="Replace with"
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
        className="h-8 w-[14rem] max-sm:w-auto max-sm:min-w-0 max-sm:flex-1 max-sm:basis-[60%]"
      />
      <Button
        variant="secondary"
        size="sm"
        disabled={!find.count}
        onClick={() => editor.commands.replaceCurrent(replacement)}
      >
        Replace
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={!find.count}
        onClick={() => editor.commands.replaceAll(replacement)}
      >
        Replace all
      </Button>
      <Button
        variant="quiet"
        size="icon-sm"
        className="ml-auto"
        aria-label="Close find"
        onClick={close}
      >
        <X className="size-4" />
      </Button>
    </div>
  );
}
