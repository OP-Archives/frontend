import { ArchiveProvider } from '@op/core/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { archiveClient } from './src/api';
import { NavigationProvider, useNav } from './src/navigation';
import { PlayerScreen } from './src/screens/PlayerScreen';
import { SyncScreen } from './src/screens/SyncScreen';
import { TenantsScreen } from './src/screens/TenantsScreen';
import { VodsScreen } from './src/screens/VodsScreen';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

function CurrentScreen() {
  const { route } = useNav();
  switch (route.name) {
    case 'tenants':
      return <TenantsScreen />;
    case 'vods':
      return <VodsScreen tenant={route.tenant} displayName={route.displayName} />;
    case 'player':
      return <PlayerScreen tenant={route.tenant} vodId={route.vodId} title={route.title} />;
    case 'sync':
      return <SyncScreen />;
  }
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ArchiveProvider client={archiveClient}>
        <NavigationProvider>
          <StatusBar style="light" />
          <CurrentScreen />
        </NavigationProvider>
      </ArchiveProvider>
    </QueryClientProvider>
  );
}
