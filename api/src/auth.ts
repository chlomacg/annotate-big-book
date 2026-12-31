import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { drizzledb } from './db'; // your drizzle instance
import * as schema from './db/schema';

export const auth = betterAuth({
  database: drizzleAdapter(drizzledb, {
    provider: 'pg',
    schema,
  }),

  baseURL: process.env.BETTER_AUTH_URL,
  basePath: '/auth',
  trustedOrigins: ['https://annotationsanonymous.com', 'https://www.annotationsanonymous.com', 'http://localhost:5173'],

  user: {
    // `input: false` means only our onboarding endpoint can write these.
    additionalFields: {
      username: { type: 'string', required: false, input: false },
      onboarded: { type: 'boolean', required: false, defaultValue: false, input: false },
    },
  },
  // Otherwise a signed-in client could rewrite `name` (the public display name) or `image` directly.
  disabledPaths: ['/update-user'],

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      mapProfileToUser: async (profile) => {
        // `name` is private until onboarding overwrites it. `image: undefined` drops the Google photo.
        return { email: profile.email, name: profile.name, image: undefined };
      },
    },
  },
  //...other options
});
