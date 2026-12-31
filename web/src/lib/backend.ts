import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { describeError, isRejection } from './errors';
import { createTRPCClient, httpBatchLink, routerType } from '@trpc/client';
import { createTRPCContext, createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { createAuthClient } from 'better-auth/react';
import { inferAdditionalFields } from 'better-auth/client/plugins';
import type { AppRouter } from '../../../api/src/appRouter';
import superjson from 'superjson';

export const { TRPCProvider, useTRPC, useTRPCClient } = createTRPCContext<AppRouter>();

declare module '@tanstack/react-query' {
  interface Register {
    /** `action` says what failed. `inline` means the screen shows the error itself. */
    queryMeta: { action?: string; inline?: boolean };
    mutationMeta: { action?: string; inline?: boolean };
  }
}

function report(error: unknown, meta: { action?: string; inline?: boolean } | undefined) {
  if (!meta?.inline) toast.error(`${meta?.action ?? 'Something failed'}. ${describeError(error)}`);
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (error, query) => report(error, query.meta) }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => report(error, mutation.meta),
  }),
  defaultOptions: {
    queries: { retry: (failures, error) => failures < 2 && !isRejection(error) },
  },
});

const baseURL = import.meta.env.VITE_BETTER_AUTH_URL;
if (!baseURL) {
  throw new Error('VITE_BETTER_AUTH_URL is not set. Add it to web/.env.development or web/.env.production.');
}

export const trpcClient = createTRPCClient({
  router: routerType<AppRouter>(),
  links: [
    httpBatchLink({
      url: `${baseURL}/trpc`,
      transformer: superjson,
      maxURLLength: 2083,
      fetch(url, options) {
        return fetch(url, {
          ...options,
          credentials: 'include',
        });
      },
    }),
  ],
});

export const trpc = createTRPCOptionsProxy<AppRouter>({
  client: trpcClient,
  queryClient,
});

export const authClient = createAuthClient({
  baseURL,
  basePath: '/auth',
  fetchOptions: { credentials: 'include' },
  plugins: [
    // Mirrors `user.additionalFields` in api/src/auth.ts.
    inferAdditionalFields({
      user: {
        username: { type: 'string', required: false, input: false },
        onboarded: { type: 'boolean', required: false, input: false },
      },
    }),
  ],
});

export type Session = typeof authClient.$Infer.Session;
