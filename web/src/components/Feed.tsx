import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { trpc } from '../lib/backend';
import { Post, type PostData } from './Post';
import { InteractionButtons } from './PostInteractionButtons';
import { ThreadDrawer } from './timeline/ThreadDrawer';
import { PostSkeletons } from './PostSkeleton';
import { LoadError } from './LoadError';

export function Feed({ promptLogin }: { promptLogin: () => void }) {
  const {
    error,
    data: posts,
    refetch,
    isFetching,
  } = useQuery(trpc.post.fetchMostRecent.queryOptions(50, { meta: { inline: true } }));
  const [thread, setThread] = useState<PostData | null>(null);

  const failure = error && (
    <LoadError what="The feed couldn’t be loaded" error={error} retry={refetch} retrying={isFetching} />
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
    <>
      {failure}
      {posts.length === 0 && <p className="py-4 text-muted-foreground">No posts yet. Yours could be the first.</p>}
      {posts.map((postData) => (
        <div className="flex flex-col gap-6 py-4" key={postData.id}>
          <Post postData={postData} />
          <InteractionButtons postId={postData.id} promptLogin={promptLogin} onReply={() => setThread(postData)} />
        </div>
      ))}
      {thread && <ThreadDrawer post={thread} onClose={() => setThread(null)} promptLogin={promptLogin} />}
    </>
  );
}
