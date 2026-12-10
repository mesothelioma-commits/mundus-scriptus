import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { APP_NAME } from '@wb/core/shared';
import { about, desktop } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';

/** The installed version, with what it is built on: what to quote when reporting a problem. */
export function AboutDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [copied, setCopied] = useState(false);
  const version = about?.version ?? 'development build';
  const rows: { label: string; value?: string; folder?: boolean }[] = [
    { label: 'Version', value: version },
    { label: 'Electron', value: about?.electron },
    { label: 'Chromium', value: about?.chrome },
    { label: 'Node.js', value: about?.node },
    { label: 'Worlds folder', value: about?.worldsDir, folder: true },
    { label: 'App data', value: about?.dataDir, folder: true },
  ].filter((r) => r.value);

  const copy = () => {
    const text = [APP_NAME, ...rows.map((r) => `${r.label}: ${r.value}`)].join('\n');
    // No clipboard on plain-HTTP pages (another device on the home network).
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`About ${APP_NAME}`}
      description="Novel writing and worldbuilding. Everything stays on this computer."
      width="w-[30rem]"
      footer={
        <>
          <Button variant="quiet" onClick={copy}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? 'Copied' : 'Copy details'}
          </Button>
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </>
      }
    >
      <p className="font-heading text-2xl sm:text-display">
        {APP_NAME} <span className="text-muted">{version}</span>
      </p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="contents">
            <dt className="text-muted">{r.label}</dt>
            <dd className="min-w-0 truncate font-ui tabular-nums" title={r.value}>
              {r.folder && desktop ? (
                <button
                  type="button"
                  className="max-w-full truncate text-left hover:text-accent hover:underline"
                  onClick={() => void desktop?.reveal(r.value!)}
                >
                  {r.value}
                </button>
              ) : (
                r.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
