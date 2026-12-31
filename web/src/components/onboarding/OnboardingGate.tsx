import { Navigate, useLocation } from 'react-router-dom';
import { authClient } from '@/lib/backend';
import { onboardingRedirect, ONBOARDING_PATH } from '../../../../api/src/shared/routing';

/** Keeps users who haven't finished onboarding on that page. The API enforces the same rule on its own. */
export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const { data, isPending } = authClient.useSession();
  const { pathname } = useLocation();

  // Other pages render while the session loads; onboarding waits so it doesn't bounce a signed-in user.
  if (isPending) return pathname === ONBOARDING_PATH ? null : children;

  const target = onboardingRedirect(pathname, data?.user);
  return target ? <Navigate to={target} replace /> : children;
}
