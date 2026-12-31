import { useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Feed } from './components/Feed';
import { authClient, queryClient, trpc } from './lib/backend';
import { Button } from './components/ui/Button';
import { LoginDialog } from './components/LoginDialog';
import { toast } from './components/ui/toast';
import { SessionErrors } from './components/SessionErrors';
import { signOut } from './lib/auth';
import { BigBookReader } from './components/BigBookReader';
import { PromptLoginContext } from './lib/hooks/usePromptLogin';
import { PostEditor } from './components/post-editor/PostEditor';
import { useMutation } from '@tanstack/react-query';
import type { PortableTextBlock } from '@portabletext/editor';
import { trimPortableTextBlocks } from './lib/utils';
import { ProfileMenu } from './components/ProfileMenu';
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

  const session = sessionData?.session;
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
                  {session && user ? (
                    <ProfileMenu userId={user.id} name={user.name} handle={user.username ?? ''} onLogOut={signOut} />
                  ) : (
                    <Button
                      className="absolute top-0 right-0 m-4"
                      onClick={promptLogin({
                        message: 'Hello 👋',
                        description: 'Come on in!',
                      })}
                    >
                      Log in
                    </Button>
                  )}
                  <div className="py-8 divide-y-2 dark:divide-gray-400 mx-4 sm:w-lg md:w-2xl flex flex-col">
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
