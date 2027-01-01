import { authClient } from '@/lib/backend';
import { Modal } from './ui/Dialog';
import { toast } from './ui/toast';
import { ONBOARDING_PATH } from '../../../api/src/shared/routing';

export function LoginDialog({
  loginPrompted,
  setLoginPrompted,
  prompt,
  callbackURL = import.meta.env.VITE_FRONTEND_URL,
}: {
  loginPrompted: boolean;
  setLoginPrompted: (_: boolean) => void;
  prompt: { message: string; description: string };
  callbackURL?: string;
}) {
  const signIn = async () => {
    const { error } = await authClient.signIn
      .social({
        provider: 'google',
        callbackURL,
        newUserCallbackURL: new URL(ONBOARDING_PATH, callbackURL).href,
        errorCallbackURL: callbackURL,
      })
      .catch((error: Error) => ({ error }));
    if (error) toast.error(`Couldn’t start Google sign-in: ${error.message || 'the server can’t be reached'}.`);
  };
  return (
    <Modal open={loginPrompted} onClose={() => setLoginPrompted(false)} title={prompt.message}>
      <p className="text-sm text-muted-foreground">{prompt.description}</p>
      <button
        onClick={signIn}
        className="cursor-pointer p-2 bg-primary text-primary-foreground font-semibold font-sans mt-3 w-full rounded-lg"
      >
        Sign in with Google
      </button>
    </Modal>
  );
}
