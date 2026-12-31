import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import type { PortableTextBlock } from '@portabletext/editor';
import { authClient, queryClient, trpc } from '@/lib/backend';
import { trimPortableTextBlocks } from '@/lib/utils';
import { usePromptLogin } from '@/lib/hooks/usePromptLogin';
import { useUrlTab } from '@/lib/hooks/useUrlTab';
import { moreOf } from '@/lib/more';
import { PostEditor } from './post-editor/PostEditor';
import { PostList } from './PostList';
import { PostSkeletons } from './PostSkeleton';
import { Button } from './ui/Button';
import { Tab, Tabs } from './ui/Tabs';
import { toast } from './ui/toast';

const PAGE = 50;

export function FeedPage() {
  const { data: session, isPending } = authClient.useSession();
  const user = session?.user;
  const promptLogin = usePromptLogin();
  const tab = useUrlTab(user ? 'timeline' : 'explore');

  const send = useMutation({
    ...trpc.post.send.mutationOptions(),
    meta: { action: 'Your post wasn’t sent, but your draft is saved' },
    onSuccess: async () => {
      await queryClient.invalidateQueries(trpc.post.pathFilter());
      toast('Post sent!');
    },
  });

  /** Resolves to true once the post is saved. */
  const sendPost = async (post: PortableTextBlock[]) => {
    if (trimPortableTextBlocks(post).length === 0) {
      toast.error('Your post is empty. Write something or add a quote first.');
      return false;
    }
    if (!user) {
      // The editor has already saved the draft.
      promptLogin({ message: 'Please sign in to post', description: 'Your post will be waiting for you' })();
      return false;
    }
    return send.mutateAsync(post).then(
      () => true,
      () => false, // already reported by the query client
    );
  };

  const askToJoin = promptLogin({ message: 'Please sign in', description: 'Come join the conversation' });

  return (
    <>
      <h1 className="sr-only">Feed</h1>
      <PostEditor sendPost={sendPost} />
      {/* Which tab opens first depends on whether you're signed in, so wait to know. */}
      {isPending ? (
        <PostSkeletons />
      ) : (
        <Tabs label="Feed" {...tab}>
          <Tab id="timeline" label="Timeline">
            {user ? (
              <Timeline promptLogin={askToJoin} />
            ) : (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <p>Sign in to see posts from the people you follow.</p>
                <Button onClick={askToJoin}>Log in</Button>
              </div>
            )}
          </Tab>
          <Tab id="explore" label="Explore">
            <Explore promptLogin={askToJoin} />
          </Tab>
        </Tabs>
      )}
    </>
  );
}

function Timeline({ promptLogin }: { promptLogin: () => void }) {
  const query = useInfiniteQuery(
    trpc.post.timeline.infiniteQueryOptions(
      { limit: 20 },
      {
        getNextPageParam: (last) => last.nextCursor,
        meta: { inline: true },
        // Reloading every page on each return to the window would move posts under the reader.
        refetchOnWindowFocus: false,
      },
    ),
  );
  // A post can move between pages while they load; show it once.
  const posts = query.data && [
    ...new Map(query.data.pages.flatMap((page) => page.items).map((post) => [post.id, post])).values(),
  ];
  return (
    <PostList
      query={{ ...query, data: posts }}
      more={moreOf(query)}
      what="The timeline couldn’t be loaded"
      empty="Nothing here yet. Find people in Explore, then follow them from their profile."
      promptLogin={promptLogin}
    />
  );
}

function Explore({ promptLogin }: { promptLogin: () => void }) {
  // Re-ranking while someone is reading would move posts under them.
  const query = useQuery(trpc.post.explore.queryOptions(PAGE, { meta: { inline: true }, refetchOnWindowFocus: false }));
  return (
    <PostList
      query={query}
      what="Explore couldn’t be loaded"
      empty="No posts yet. Yours could be the first."
      promptLogin={promptLogin}
    />
  );
}
