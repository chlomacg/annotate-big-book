import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/backend.ts';
import { Toaster } from './components/ui/Toaster.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';

import './index.css';
import App from './App.tsx';
import { introAnimation } from './lib/introAnimation.ts';

await introAnimation();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
      <Toaster />
    </QueryClientProvider>
  </StrictMode>,
);
