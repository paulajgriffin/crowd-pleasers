import './no-eval';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import './ui';
import { ApiProvider, createApi } from './api';
import { router } from './app/routes';
import { startUsage } from './app/usage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Design section 7: refetch when the window regains focus; no live sync.
      refetchOnWindowFocus: true,
      staleTime: 5_000,
      retry: 1,
    },
  },
});

const api = createApi();
// Before anything is drawn, so the first request already names the layout (design section 5).
startUsage(api);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ApiProvider api={api}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ApiProvider>
  </StrictMode>,
);
