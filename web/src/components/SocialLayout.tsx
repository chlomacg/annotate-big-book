import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { authClient } from '@/lib/backend';
import { PromptLoginContext } from '@/lib/hooks/usePromptLogin';
import { AccountMenu } from './AccountMenu';
import { LoginDialog } from './LoginDialog';
import { Button } from './ui/Button';

/** The frame around the feed and profile pages: sign-in box, corner buttons and a single column. */
export function SocialLayout() {
  const user = authClient.useSession().data?.user;
  const [loginPrompted, setLoginPrompted] = useState(false);
  const [prompt, setPrompt] = useState({ message: '', description: '' });

  const promptLogin =
    ({ message, description }: { message: string; description: string }) =>
    () => {
      setPrompt({ message, description });
      setLoginPrompted(true);
    };
  const logInFromHeader = promptLogin({ message: 'Hello 👋', description: 'Come on in!' });

  return (
    <PromptLoginContext value={promptLogin}>
      <div className="min-h-screen antialiased flex flex-row justify-center relative z-0">
        <LoginDialog
          prompt={prompt}
          loginPrompted={loginPrompted}
          setLoginPrompted={setLoginPrompted}
          // Back to this page on this same origin, where drafts are stored.
          callbackURL={window.location.origin + window.location.pathname + window.location.search}
        />
        {!user && (
          <Link
            to="/"
            className="absolute top-0 left-0 m-4 flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm font-medium hover:bg-muted"
          >
            <BookOpen className="size-4" /> Reader
          </Link>
        )}
        <div className="absolute top-0 right-0 m-4 flex items-center gap-2">
          {!user && <Button onClick={logInFromHeader}>Log in</Button>}
          <AccountMenu page="feed" onLogIn={logInFromHeader} />
        </div>
        <main className="mx-4 flex w-full min-w-0 flex-col pt-16 pb-8 sm:w-lg md:w-2xl">
          <Outlet />
        </main>
      </div>
    </PromptLoginContext>
  );
}
