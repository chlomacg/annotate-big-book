import { QueryClient } from '@tanstack/react-query';
import { createTRPCClient, httpBatchLink, routerType } from '@trpc/client';
import { createTRPCContext, createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { createAuthClient } from 'better-auth/react';
import { inferAdditionalFields } from 'better-auth/client/plugins';
import type { AppRouter } from '../../../api/src/appRouter';
import superjson from 'superjson';

export const { TRPCProvider, useTRPC, useTRPCClient } = createTRPCContext<AppRouter>();

export const queryClient = new QueryClient({});

const baseURL = import.meta.env.VITE_BETTER_AUTH_URL;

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
