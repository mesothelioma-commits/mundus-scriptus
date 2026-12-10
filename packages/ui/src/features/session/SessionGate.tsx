import { useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { SessionInfo } from '@wb/core/shared';
import { apiEvents, get, isRemote, post } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { FieldRow, Input } from '@/components/ui/Field';
import { ApiError } from '@/lib/api';

export const sessionKey = ['session'] as const;

/**
 * In the app's own window this is a pass-through. In a browser on another device, the app
 * stays behind the sign-in screen until the right password is given.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  if (!isRemote) return <>{children}</>;
  return <RemoteGate>{children}</RemoteGate>;
}

function RemoteGate({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: () => get<SessionInfo>('/session'),
    staleTime: Infinity,
    retry: false,
  });

  // Signed out elsewhere (Network settings on the computer, or a new password).
  useEffect(() => {
    const onSignedOut = () =>
      qc.setQueryData<SessionInfo>(sessionKey, (s) => s && { ...s, signedIn: false });
    apiEvents.addEventListener('unauthorized', onSignedOut);
    return () => apiEvents.removeEventListener('unauthorized', onSignedOut);
  }, [qc]);

  if (session.isPending) return <div className="h-full bg-bg" aria-busy="true" />;
  if (session.isError) {
    return (
      <Centered>
        <h1 className="text-2xl">Mundus Scriptus can't be reached</h1>
        <p className="text-muted">{session.error.message}</p>
        <Button onClick={() => session.refetch()}>Try again</Button>
      </Centered>
    );
  }
  if (!session.data.signedIn) return <SignIn canSignIn={session.data.canSignIn !== false} />;
  return <>{children}</>;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 bg-bg px-6 py-12 text-center">
      {children}
    </div>
  );
}

function SignIn({ canSignIn }: { canSignIn: boolean }) {
  const qc = useQueryClient();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const info = await post<SessionInfo>('/session/login', { password });
      // Start clean: anything fetched while signed out was a refusal.
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' });
      qc.setQueryData(sessionKey, info);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign in');
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Centered>
      <form onSubmit={submit} className="w-full max-w-[22rem] space-y-6 text-left">
        <div>
          <h1 className="text-3xl tracking-tight">Mundus Scriptus</h1>
          <p className="mt-2 text-sm text-muted">
            {canSignIn
              ? 'Enter the password set in Settings, Network on the computer sharing the app.'
              : 'Sharing has no password yet. Set one in Settings, Network on the computer sharing the app.'}
          </p>
        </div>
        <FieldRow label="Password">
          {(id) => (
            <Input
              id={id}
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              disabled={!canSignIn}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </FieldRow>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" disabled={!password || busy || !canSignIn} className="w-full">
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </Centered>
  );
}

/** Sign this browser out (other devices only). */
export function useSignOut() {
  const qc = useQueryClient();
  return async () => {
    const info = await post<SessionInfo>('/session/logout');
    qc.clear();
    qc.setQueryData(sessionKey, info);
  };
}
