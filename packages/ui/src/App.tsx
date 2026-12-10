import { QueryClientProvider } from '@tanstack/react-query';
import { Tooltip } from 'radix-ui';
import { queryClient, useCurrentWorld } from '@/lib/queries';
import { usePathname } from '@/lib/route';
import { ThemeRuntime } from '@/theme/runtime';
import { Toaster } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { DesignPage } from '@/features/design/DesignPage';
import { PrintPage } from '@/features/export/PrintPage';
import { Welcome } from '@/features/welcome/Welcome';
import { Shell } from '@/app/Shell';
import { isRemote, setShownWorld } from '@/lib/api';
import { SessionGate } from '@/features/session/SessionGate';
import { useLiveChanges } from '@/features/session/useLiveChanges';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Tooltip.Provider delayDuration={400}>
        <ThemeRuntime />
        <Routes />
        <Toaster />
      </Tooltip.Provider>
    </QueryClientProvider>
  );
}

function Routes() {
  const path = usePathname();
  if (path.startsWith('/design')) return <DesignPage />;
  return <SessionGate>{path.startsWith('/print') ? <PrintPage /> : <WorldGate />}</SessionGate>;
}

/** Show the welcome screen until a world is open, then the workspace. */
function WorldGate() {
  const current = useCurrentWorld();
  const worldId = current.data?.world.id ?? null;
  // Before any child asks for world data, so every call says which world it is for.
  setShownWorld(worldId);
  useLiveChanges(worldId);

  if (current.isPending) {
    return <div className="h-full bg-bg" aria-busy="true" />;
  }
  if (current.isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-bg text-center">
        <h1 className="text-2xl">
          {isRemote
            ? 'Mundus Scriptus can’t be reached'
            : 'The app could not start its local server'}
        </h1>
        <p className="max-w-[28rem] text-muted">{current.error.message}</p>
        <Button onClick={() => current.refetch()}>Try again</Button>
      </div>
    );
  }
  if (!current.data) return <Welcome />;
  // Remount the workspace when the world changes so no state leaks between worlds.
  return <Shell key={current.data.world.id} current={current.data} />;
}
