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
  if (path.startsWith('/print')) return <PrintPage />;
  return <WorldGate />;
}

/** Show the welcome screen until a world is open, then the workspace. */
function WorldGate() {
  const current = useCurrentWorld();

  if (current.isPending) {
    return <div className="h-full bg-bg" aria-busy="true" />;
  }
  if (current.isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-bg text-center">
        <h1 className="text-2xl">The app could not start its local server</h1>
        <p className="max-w-[28rem] text-muted">{current.error.message}</p>
        <Button onClick={() => current.refetch()}>Try again</Button>
      </div>
    );
  }
  if (!current.data) return <Welcome />;
  // Remount the workspace when the world changes so no state leaks between worlds.
  return <Shell key={current.data.world.id} current={current.data} />;
}
