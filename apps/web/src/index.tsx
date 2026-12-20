import { ArchiveProvider } from '@op/core/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { App } from './App';
import { archiveClient } from '@/utils/archive-client';
import { queryClient } from '@/utils/queryClient';
import './index.css';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Root element not found');
}

createRoot(root).render(
  <StrictMode>
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <ArchiveProvider client={archiveClient}>
          <App />
        </ArchiveProvider>
      </QueryClientProvider>
    </HelmetProvider>
  </StrictMode>
);
