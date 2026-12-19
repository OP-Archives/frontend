import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { ArchiveClient } from '../archive-client';
import { archiveQueries } from '../queries';
import type { ArchiveQueries } from '../queries';

interface ArchiveContextValue {
  client: ArchiveClient;
  queries: ArchiveQueries;
}

const ArchiveContext = createContext<ArchiveContextValue | null>(null);

/** Each app creates its own client (base URL from its env) and provides it here. */
export function ArchiveProvider({ client, children }: { client: ArchiveClient; children: ReactNode }) {
  const value = useMemo(() => ({ client, queries: archiveQueries(client) }), [client]);
  return <ArchiveContext.Provider value={value}>{children}</ArchiveContext.Provider>;
}

export function useArchive(): ArchiveContextValue {
  const ctx = useContext(ArchiveContext);
  if (!ctx) throw new Error('Wrap the app in <ArchiveProvider client={...}>');
  return ctx;
}
