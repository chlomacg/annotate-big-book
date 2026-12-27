import { authClient } from '@/lib/backend';
import { MinimalDialog } from './my-ui/Dialog';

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
    await authClient.signIn.social({
      provider: 'google',
      callbackURL,
    });
  };
  return (
    <MinimalDialog open={loginPrompted} onClose={() => setLoginPrompted(false)} title={prompt.message}>
      <h1>{prompt.description}</h1>
      <button
        onClick={signIn}
        className="cursor-pointer p-2 bg-primary text-primary-foreground font-semibold font-sans mt-3 w-full rounded-lg"
      >
        Sign in with Google
      </button>
    </MinimalDialog>
  );
}
