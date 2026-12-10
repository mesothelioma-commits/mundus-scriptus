import { useState, type ReactNode } from 'react';
import { Check, Copy, Globe, House, Laptop, ShieldAlert } from 'lucide-react';
import type { HostStatus, NetworkMode } from '@wb/core/shared';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Dialog';
import { FieldRow, Input } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { toast, toastError } from '@/components/ui/Toast';
import { QrCode } from './QrCode';
import {
  useHostStatus,
  useSetHostPassword,
  useSignOutAllDevices,
  useSignOutDevice,
  useUpdateHost,
} from './host';

const MODES: { id: NetworkMode; label: string; icon: ReactNode; text: string }[] = [
  {
    id: 'offline',
    label: 'Offline',
    icon: <Laptop className="size-5" />,
    text: 'Only this computer. Nothing is reachable from the network.',
  },
  {
    id: 'lan',
    label: 'Home network',
    icon: <House className="size-5" />,
    text: 'Phones, tablets and computers on the same network (or your own VPN, such as Tailscale) can sign in from a browser.',
  },
  {
    id: 'internet',
    label: 'Internet',
    icon: <Globe className="size-5" />,
    text: 'Any device that can reach this computer, for example through port forwarding or a tunnel. Needs HTTPS.',
  },
];

/** Network sharing: who else may use the app, how they sign in, and who has. */
export function NetworkView() {
  const status = useHostStatus({ live: true });
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[46rem] px-4 sm:px-8 py-5 sm:py-8">
        <h1 className="text-2xl">Network sharing</h1>
        <p className="mt-1 text-sm text-muted">
          Use Mundus Scriptus from other devices, in their web browser, while this computer has it
          open. Your worlds stay on this computer. The app never connects anywhere by itself.
        </p>
        {status.isPending && <div className="mt-8" aria-busy="true" />}
        {status.isError && <p className="mt-8 text-danger">{status.error.message}</p>}
        {status.data && <NetworkSettings status={status.data} />}
      </div>
    </div>
  );
}

function NetworkSettings({ status }: { status: HostStatus }) {
  const update = useUpdateHost();
  const setMode = (mode: NetworkMode) => {
    // Internet sharing without HTTPS would send the password in the clear.
    const https = mode === 'internet' && status.https === 'off' && !status.behindProxy;
    update.mutate(https ? { mode, https: 'self-signed' } : { mode }, { onError: toastError });
  };

  return (
    <>
      <section className="mt-8" aria-labelledby="net-mode">
        <h2 id="net-mode" className="text-lg">
          Who can use the app
        </h2>
        <div
          role="radiogroup"
          aria-labelledby="net-mode"
          className="mt-3 grid gap-3 sm:grid-cols-3"
        >
          {MODES.map((m) => {
            const locked = m.id !== 'offline' && !status.hasPassword;
            const active = status.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={locked || update.isPending}
                onClick={() => setMode(m.id)}
                className={cn(
                  'flex flex-col gap-1.5 rounded-card border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                  active ? 'border-accent bg-accent-soft' : 'bg-surface hover:border-line-strong',
                )}
              >
                <span
                  className={cn('flex items-center gap-2 font-medium', active && 'text-accent')}
                >
                  {m.icon}
                  {m.label}
                </span>
                <span className="text-sm text-muted">{m.text}</span>
              </button>
            );
          })}
        </div>
        {!status.hasPassword && (
          <p className="mt-2 text-sm text-muted">Set a password below before sharing.</p>
        )}
        {status.mode === 'internet' && (
          <div className="mt-4 flex gap-3 rounded-card border border-warning p-3 text-sm">
            <ShieldAlert className="size-5 shrink-0 text-warning" />
            <div>
              <div className="font-medium">Anyone who finds the address can try the password</div>
              <p className="mt-1 text-muted">
                Use a long password that you don’t use anywhere else. Wrong guesses are slowed down,
                but a weak password can still be guessed. Mundus Scriptus doesn’t open ports on your
                router: forward port {status.port} yourself, or use a tunnel such as Tailscale or
                Cloudflare Tunnel, or a reverse proxy.
              </p>
            </div>
          </div>
        )}
        <ShareStatus status={status} />
      </section>

      <PasswordSection status={status} />
      <ConnectionSection
        key={`${status.port}-${status.https}-${status.certFile}-${status.keyFile}`}
        status={status}
      />
      <DevicesSection status={status} />
    </>
  );
}

function ShareStatus({ status }: { status: HostStatus }) {
  const [shown, setShown] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);
  if (status.mode === 'offline') return null;
  if (status.error) {
    return (
      <div role="alert" className="mt-4 rounded-card border border-danger p-3 text-sm">
        <div className="font-medium text-danger">Not shared</div>
        <p className="mt-1">{status.error}</p>
      </div>
    );
  }
  if (!status.running) return null;
  const url = status.urls[Math.min(shown, status.urls.length - 1)];
  const copy = (u: string) =>
    void navigator.clipboard.writeText(u).then(() => {
      setCopied(u);
      setTimeout(() => setCopied(null), 1500);
    });

  return (
    <div className="mt-4 flex flex-wrap gap-6 rounded-card border bg-surface p-4" role="status">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 font-medium">
          <span className="size-2 rounded-full bg-success" aria-hidden />
          Shared
        </div>
        {status.urls.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            This computer isn’t on a network right now. Connect it, then come back here for the
            address.
          </p>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted">
              On the other device, open this address in a browser:
            </p>
            <ul className="mt-2 space-y-1">
              {status.urls.map((u, i) => (
                <li key={u} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShown(i)}
                    aria-pressed={i === shown}
                    className={cn(
                      'truncate font-ui text-md tabular-nums',
                      i === shown ? 'text-ink' : 'text-muted hover:text-ink',
                    )}
                  >
                    {u}
                  </button>
                  <Button
                    variant="quiet"
                    size="icon-sm"
                    aria-label={`Copy ${u}`}
                    onClick={() => copy(u)}
                  >
                    {copied === u ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  </Button>
                </li>
              ))}
            </ul>
            {status.https === 'self-signed' && (
              <p className="mt-3 text-sm text-muted">
                The browser will warn that the connection isn’t private, because the certificate was
                made on this computer rather than bought. Choose to continue (often under
                “Advanced”). The connection is still encrypted.
              </p>
            )}
            <p className="mt-3 text-xs text-muted">
              If the other device can’t connect, allow Mundus Scriptus through this computer’s
              firewall (Windows asks the first time; on Linux, open port {status.port} in ufw or
              firewalld).
            </p>
          </>
        )}
      </div>
      {url && (
        <QrCode
          text={url}
          label={`QR code for ${url}`}
          className="size-36 shrink-0 rounded-control border"
        />
      )}
    </div>
  );
}

function PasswordSection({ status }: { status: HostStatus }) {
  const setPassword = useSetHostPassword();
  const [open, setOpen] = useState(!status.hasPassword);
  const [password, setPw] = useState('');
  const [again, setAgain] = useState('');
  const mismatch = again.length > 0 && again !== password;
  const tooShort = password.length > 0 && password.length < 8;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setPassword.mutate(password, {
      onSuccess: () => {
        toast(
          status.hasPassword
            ? 'Password changed. Every device has to sign in again.'
            : 'Password set.',
        );
        setPw('');
        setAgain('');
        setOpen(false);
      },
      onError: toastError,
    });
  };

  return (
    <section className="mt-10 border-t pt-8" aria-labelledby="net-password">
      <h2 id="net-password" className="text-lg">
        Password
      </h2>
      <p className="mt-1 text-sm text-muted">
        Other devices sign in with this once, then stay signed in for 30 days. It is stored on this
        computer as a one-way hash.
      </p>
      {open ? (
        <form onSubmit={save} className="mt-4 grid max-w-[24rem] gap-4">
          <FieldRow
            label={status.hasPassword ? 'New password' : 'Password'}
            error={tooShort ? 'Use at least 8 characters' : null}
          >
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPw(e.target.value)}
              />
            )}
          </FieldRow>
          <FieldRow label="Type it again" error={mismatch ? 'The two don’t match' : null}>
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="new-password"
                value={again}
                onChange={(e) => setAgain(e.target.value)}
              />
            )}
          </FieldRow>
          {status.hasPassword && (
            <p className="text-sm text-muted">Changing it signs every device out.</p>
          )}
          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={password.length < 8 || again !== password || setPassword.isPending}
            >
              {status.hasPassword ? 'Change password' : 'Set password'}
            </Button>
            {status.hasPassword && (
              <Button variant="quiet" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      ) : (
        <Button variant="secondary" size="sm" className="mt-4" onClick={() => setOpen(true)}>
          Change password
        </Button>
      )}
    </section>
  );
}

function ConnectionSection({ status }: { status: HostStatus }) {
  const update = useUpdateHost();
  const [port, setPort] = useState(String(status.port));
  const [certFile, setCertFile] = useState(status.certFile ?? '');
  const [keyFile, setKeyFile] = useState(status.keyFile ?? '');
  const portNumber = Number(port);
  const portValid = Number.isInteger(portNumber) && portNumber >= 1024 && portNumber <= 65_535;
  const run = (input: Parameters<typeof update.mutate>[0]) =>
    update.mutate(input, { onError: toastError });

  return (
    <section className="mt-10 border-t pt-8" aria-labelledby="net-connection">
      <h2 id="net-connection" className="text-lg">
        Connection
      </h2>
      <div className="mt-4 grid gap-6">
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (portValid) run({ port: portNumber });
          }}
        >
          <FieldRow
            label="Port"
            help="1024 to 65535"
            error={port && !portValid ? 'Use a number from 1024 to 65535' : null}
          >
            {(id) => (
              <Input
                id={id}
                inputMode="numeric"
                value={port}
                onChange={(e) => setPort(e.target.value.trim())}
                className="w-[8rem] tabular-nums"
              />
            )}
          </FieldRow>
          <Button
            type="submit"
            variant="secondary"
            disabled={!portValid || portNumber === status.port}
          >
            Use this port
          </Button>
        </form>

        <div>
          <div className="mb-1.5 text-sm font-medium">HTTPS</div>
          <Segmented
            label="HTTPS"
            value={status.https}
            onChange={(https) => run({ https })}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'self-signed', label: 'Made on this computer' },
              { value: 'own', label: 'My own certificate' },
            ]}
          />
          <p className="mt-2 text-sm text-muted">
            {status.https === 'off'
              ? 'Fine on a home network you trust. Turn it on to encrypt the connection, for example on shared Wi-Fi.'
              : status.https === 'self-signed'
                ? 'Encrypted with a certificate made on this computer. Browsers warn about it once.'
                : 'Encrypted with a certificate you have, for example for your own domain name.'}
          </p>
          {status.https === 'own' && (
            <form
              className="mt-3 grid max-w-[32rem] gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                run({ certFile: certFile.trim() || null, keyFile: keyFile.trim() || null });
              }}
            >
              <FieldRow label="Certificate file (PEM)">
                {(id) => (
                  <Input
                    id={id}
                    value={certFile}
                    onChange={(e) => setCertFile(e.target.value)}
                    placeholder="/path/to/fullchain.pem"
                  />
                )}
              </FieldRow>
              <FieldRow label="Private key file (PEM)">
                {(id) => (
                  <Input
                    id={id}
                    value={keyFile}
                    onChange={(e) => setKeyFile(e.target.value)}
                    placeholder="/path/to/privkey.pem"
                  />
                )}
              </FieldRow>
              <div>
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={!certFile.trim() || !keyFile.trim()}
                >
                  Use these files
                </Button>
              </div>
            </form>
          )}
        </div>

        {status.mode === 'internet' && (
          <label className="flex max-w-[36rem] items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={status.behindProxy}
              onChange={(e) => run({ behindProxy: e.target.checked })}
            />
            <span>
              <span className="font-medium">Behind a reverse proxy on this computer</span>
              <span className="block text-muted">
                For Caddy, nginx or a tunnel client that handles HTTPS itself. The app then only
                accepts connections from this computer, on plain HTTP.
              </span>
            </span>
          </label>
        )}
      </div>
    </section>
  );
}

function DevicesSection({ status }: { status: HostStatus }) {
  const signOut = useSignOutDevice();
  const signOutAll = useSignOutAllDevices();
  const [confirmAll, setConfirmAll] = useState(false);
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <section className="mt-10 border-t pt-8 pb-8" aria-labelledby="net-devices">
      <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
        <h2 id="net-devices" className="text-lg">
          Signed-in devices
        </h2>
        {status.sessions.length > 0 && (
          <Button variant="quiet" size="sm" onClick={() => setConfirmAll(true)}>
            Sign out all
          </Button>
        )}
      </div>
      {status.sessions.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No other device has signed in.</p>
      ) : (
        <ul className="mt-3 divide-y border-y">
          {status.sessions.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{s.label}</div>
                <div className="text-xs text-muted">
                  Signed in {fmt(s.created)} · last used {fmt(s.lastSeen)}
                </div>
              </div>
              <Button
                variant="quiet"
                size="sm"
                onClick={() => signOut.mutate(s.id, { onError: toastError })}
                aria-label={`Sign out ${s.label}`}
              >
                Sign out
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title="Sign out every device?"
        description="Each one will need the password to sign in again."
        confirmLabel="Sign out all"
        onConfirm={() =>
          signOutAll.mutate(undefined, {
            onSuccess: () => setConfirmAll(false),
            onError: toastError,
          })
        }
      />
    </section>
  );
}
