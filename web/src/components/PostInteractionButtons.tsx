import { HeartIcon, RefreshCw, MessageSquare } from 'lucide-react';
import { authClient, queryClient, trpc } from '../lib/backend';
import { useMutation, useQuery } from '@tanstack/react-query';

export function InteractionButtons({
  postId,
  promptLogin,
  onReply,
}: {
  postId: string;
  promptLogin: () => void;
  /** Left out where the reply editor is already showing. */
  onReply?: () => void;
}) {
  const signedIn = !!authClient.useSession().data;
  const mine = useQuery(
    trpc.post.interactions.byUser.queryOptions(postId, {
      enabled: signedIn,
      meta: { action: 'Couldn’t load your likes and reposts' },
    }),
  );
  const stats = useQuery(
    trpc.post.interactions.getStats.queryOptions(postId, { meta: { action: 'Couldn’t load reply counts' } }),
  );

  // Returned so the mutation stays pending until the fresh state has arrived.
  const refresh = () => queryClient.invalidateQueries({ queryKey: trpc.post.interactions.byUser.queryKey(postId) });
  const like = useMutation({
    ...trpc.post.setLikeOnPost.mutationOptions(),
    meta: { action: 'Your like wasn’t saved' },
    onSuccess: refresh,
  });
  const repost = useMutation({
    ...trpc.post.setRepost.mutationOptions(),
    meta: { action: 'Your repost wasn’t saved' },
    onSuccess: refresh,
  });

  const liked = signedIn && (like.isPending ? like.variables.likeState : !!mine.data?.liked);
  const reposted = signedIn && (repost.isPending ? repost.variables.repostState : !!mine.data?.reposted);
  const replyCount = stats.data?.replies ?? 0;

  return (
    <div className="flex flex-row justify-evenly">
      <button
        type="button"
        aria-label="Like"
        aria-pressed={liked}
        disabled={like.isPending}
        className="cursor-pointer group aria-pressed:text-[#ff0d5d]"
        onClick={() => (signedIn ? like.mutate({ postId, likeState: !liked }) : promptLogin())}
      >
        <HeartIcon className="size-6 stroke-[1.75] group-aria-pressed:fill-[#ff0d5d]" />
      </button>
      <button
        type="button"
        aria-label="Repost"
        aria-pressed={reposted}
        disabled={repost.isPending}
        className="cursor-pointer aria-pressed:text-[#1a9c3e] dark:aria-pressed:text-[#66d973]"
        onClick={() => (signedIn ? repost.mutate({ postId, repostState: !reposted }) : promptLogin())}
      >
        <RefreshCw size="22px" />
      </button>
      <button
        type="button"
        aria-label={`Reply (${replyCount} so far)`}
        className="flex cursor-pointer items-center gap-2 disabled:cursor-default"
        disabled={!onReply}
        onClick={onReply}
      >
        <MessageSquare size="22px" />
        {replyCount > 0 && <span className="dark:text-gray-400">{replyCount}</span>}
      </button>
    </div>
  );
}
