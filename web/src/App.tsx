import { useState } from 'react';
import { BrowserRouter, Link, Routes, Route } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { Feed } from './components/Feed';
import { authClient, queryClient, trpc } from './lib/backend';
import { Button } from './components/ui/Button';
import { LoginDialog } from './components/LoginDialog';
import { toast } from './components/ui/toast';
import { SessionErrors } from './components/SessionErrors';
import { BigBookReader } from './components/BigBookReader';
import { PromptLoginContext } from './lib/hooks/usePromptLogin';
import { PostEditor } from './components/post-editor/PostEditor';
import { useMutation } from '@tanstack/react-query';
import type { PortableTextBlock } from '@portabletext/editor';
import { trimPortableTextBlocks } from './lib/utils';
import { AccountMenu } from './components/AccountMenu';
import { OnboardingGate } from './components/onboarding/OnboardingGate';
import { OnboardingPage } from './components/onboarding/OnboardingPage';
import { ONBOARDING_PATH } from '../../api/src/shared/routing';

function App() {
  const {
    data: sessionData,
    // isPending, //loading state
    // error, //error object
    // refetch, //refetch the session
  } = authClient.useSession();

  const user = sessionData?.user;

  const [loginPrompted, setLoginPrompted] = useState(false);
  const [prompt, setPrompt] = useState({ message: '', description: '' });

  const promptLogin =
    ({ message, description }: { message: string; description: string }) =>
    () => {
      setPrompt({ message, description });
      setLoginPrompted(true);
    };

  const sendPostMutation = useMutation({
    ...trpc.post.send.mutationOptions(),
    meta: { action: 'Your post wasn’t sent, but your draft is saved' },
    onSuccess: async (postId?: string) => {
      // Refresh feed
      const queryKey = trpc.post.fetchMostRecent.queryKey();
      await queryClient.invalidateQueries({ queryKey });

      toast('Post sent!');
    },
  });

  const promptLoginToPost = promptLogin({
    message: 'Please sign in to post',
    description: 'Your post will be waiting for you',
  });

  const logInFromHeader = promptLogin({ message: 'Hello 👋', description: 'Come on in!' });

  /** Resolves to true once the post is saved. */
  const sendPost = async (post: PortableTextBlock[]) => {
    if (trimPortableTextBlocks(post).length === 0) {
      toast.error('Your post is empty. Write something or add a quote first.');
      return false;
    }
    if (!user) {
      promptLoginToPost(); // the editor has already saved the draft
      return false;
    }
    return sendPostMutation.mutateAsync(post).then(
      () => true,
      () => false, // already reported by the query client
    );
  };

  return (
    <BrowserRouter>
      <SessionErrors />
      <OnboardingGate>
        <Routes>
          <Route path={ONBOARDING_PATH} element={<OnboardingPage />} />
          <Route path="/" element={<BigBookReader />}></Route>
          <Route
            path="/social"
            element={
              <PromptLoginContext value={promptLogin}>
                <div className="min-h-screen antialiased flex flex-row justify-center relative z-0">
                  <LoginDialog
                    prompt={prompt}
                    loginPrompted={loginPrompted}
                    setLoginPrompted={setLoginPrompted}
                    // Back to the feed on this same origin, where the draft is stored.
                    callbackURL={`${window.location.origin}/social`}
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
                  <div className="py-8 divide-y-2 divide-border mx-4 sm:w-lg md:w-2xl flex flex-col">
                    <PostEditor sendPost={sendPost} />
                    <Feed
                      promptLogin={promptLogin({
                        message: 'Please sign in',
                        description: 'Come join the conversation',
                      })}
                    />
                  </div>
                </div>
              </PromptLoginContext>
            }
          />
          <Route
            path="*"
            element={
              <main className="mx-auto flex max-w-md flex-col gap-3 px-4 py-16 font-sans">
                <h1 className="text-xl font-bold">Page not found</h1>
                <p>There’s no page at this address.</p>
                <a href="/" className="underline">
                  Go to the reader
                </a>
              </main>
            }
          />
        </Routes>
      </OnboardingGate>
    </BrowserRouter>
  );
}

export default App;
