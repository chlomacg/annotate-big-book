import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { Post, type PostData } from './Post';
import { InteractionButtons } from './PostInteractionButtons';
import { ThreadDrawer } from './timeline/ThreadDrawer';
import { PostSkeletons } from './PostSkeleton';
import { LoadError } from './LoadError';
import { LoadMore, type More } from './ui/LoadMore';
import { OpenThread } from '@/lib/hooks/useOpenThread';
import { profilePath } from '@/lib/paths';

/** A column of posts from any query, with its loading, failure and empty states. */
export function PostList({
  query: { data: posts, error, refetch, isFetching },
  what,
  empty,
  promptLogin,
  more,
}: {
  query: {
    data: PostData[] | undefined;
    error: { message: string } | null;
    refetch: () => unknown;
    isFetching: boolean;
  };
  /** Said if loading fails, e.g. "The timeline couldn’t be loaded". */
  what: string;
  empty: ReactNode;
  promptLogin: () => void;
  /** For lists that load further pages as you scroll. */
  more?: More;
}) {
  const [thread, setThread] = useState<{ post: PostData; replying: boolean } | null>(null);

  // A failed later page is reported at the bottom instead.
  const failure = error && !more?.error && (
    <LoadError what={what} error={error} retry={refetch} retrying={isFetching} />
  );

  if (!posts) {
    return (
      <div>
        {failure}
        <PostSkeletons />
      </div>
    );
  }

  return (
    <OpenThread value={(post) => setThread({ post, replying: false })}>
      <div className="divide-y divide-border">
        {failure}
        {posts.length === 0 && <div className="py-4 text-muted-foreground">{empty}</div>}
        {posts.map((post) => (
          <article className="flex flex-col gap-4 py-4" key={post.id}>
            {post.reposted_by && (
              <Link
                to={profilePath(post.reposted_by.handle)}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:underline"
              >
                <RefreshCw className="size-4 text-repost" />
                {post.reposted_by.name} reposted
              </Link>
            )}
            {post.note && (
              <p className="rounded-md bg-muted px-3 py-2 text-sm break-words whitespace-pre-wrap">
                <span className="font-semibold">Your note: </span>
                {post.note}
              </p>
            )}
            <Post postData={post} />
            <InteractionButtons post={post} promptLogin={promptLogin} onReply={() => setThread({ post, replying: true })} />
          </article>
        ))}
        {more && posts.length > 0 && <LoadMore {...more} />}
      </div>
      {thread && (
        // Keyed, so choosing another post starts a fresh trail.
        <ThreadDrawer
          key={thread.post.id}
          post={thread.post}
          replying={thread.replying}
          onClose={() => setThread(null)}
          promptLogin={promptLogin}
        />
      )}
    </OpenThread>
  );
}
