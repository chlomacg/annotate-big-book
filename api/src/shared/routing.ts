export const ONBOARDING_PATH = '/onboarding';
export const FEED_PATH = '/social';

/** Where the web app should send this visitor instead of `path`, or null to stay. */
export function onboardingRedirect(path: string, user: { onboarded?: boolean | null } | undefined): string | null {
  const onOnboarding = path.replace(/\/+$/, '').toLowerCase() === ONBOARDING_PATH;

  if (user && !user.onboarded) return onOnboarding ? null : ONBOARDING_PATH;
  return onOnboarding ? FEED_PATH : null;
}
