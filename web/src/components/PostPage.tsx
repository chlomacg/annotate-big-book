import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { FEED_PATH } from '../../../api/src/shared/routing';
import { trpc } from '@/lib/backend';
import { usePromptLogin } from '@/lib/hooks/usePromptLogin';
import { PostList } from './PostList';

export function PostRoute() {
  const { id = '' } = useParams();
  // Keyed, so an open drawer doesn't carry over to the next post.
  return <PostPage key={id} id={id} />;
}

/** One post and its replies, at an address that can be shared. */
function PostPage({ id }: { id: string }) {
  useEffect(() => {
    window.scrollTo(0, 0); // braces: newer browsers return a promise here
  }, []);
  const promptLogin = usePromptLogin()({ message: 'Please sign in', description: 'Come join the conversation' });
  const post = useQuery(trpc.post.get.queryOptions(id, { meta: { inline: true } }));
  const replies = useQuery(trpc.post.fetchReplies.queryOptions(id, { enabled: !!post.data, meta: { inline: true } }));

  return (
    <>
      <Link to={FEED_PATH} className="mb-4 flex w-fit items-center gap-2 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" /> Feed
      </Link>
      <h1 className="sr-only">Post</h1>
      <PostList
        query={{ ...post, data: post.data === undefined ? undefined : post.data ? [post.data] : [] }}
        what="This post couldn’t be loaded"
        empty="This post isn’t available. It may have been deleted, or its author’s account may be private."
        promptLogin={promptLogin}
      />
      {post.data && (
        <section className="border-t border-border pt-4">
          <h2 className="font-semibold">Replies</h2>
          <PostList
            query={replies}
            what="Replies couldn’t be loaded"
            empty="No replies yet."
            promptLogin={promptLogin}
          />
        </section>
      )}
    </>
  );
}
