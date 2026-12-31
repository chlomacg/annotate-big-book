import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { trpc } from '../lib/backend';
import { Post, type PostData } from './Post';
import { InteractionButtons } from './PostInteractionButtons';
import { ThreadDrawer } from './timeline/ThreadDrawer';

export function Feed({ promptLogin }: { promptLogin: () => void }) {
  const { isPending, error, data: posts } = useQuery(trpc.post.fetchMostRecent.queryOptions(50));
  const [thread, setThread] = useState<PostData | null>(null);

  if (isPending) return 'Loading...';
  if (error) return 'Error!';

  return (
    <>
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
