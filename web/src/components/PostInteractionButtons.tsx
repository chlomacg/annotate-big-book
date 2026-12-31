import { useEffect, useRef, useState } from 'react';
import { Bookmark, HeartIcon, MessageSquare, Quote, RefreshCw } from 'lucide-react';
import { authClient, queryClient, trpc } from '../lib/backend';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BookmarkDialog } from './BookmarkDialog';
import { QuoteDrawer } from './timeline/QuoteDrawer';
import type { PostData } from './Post';
import { Menu } from './ui/Menu';
import { dismissToast, toast } from './ui/toast';

const itemClass =
  'flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap hover:bg-muted';

export function InteractionButtons({
  post,
  promptLogin,
  onReply,
}: {
  post: PostData;
  promptLogin: () => void;
  /** Left out where the reply editor is already showing. */
  onReply?: () => void;
}) {
  const postId = post.id;
  const signedIn = !!authClient.useSession().data;
  const mine = useQuery(
    trpc.post.interactions.byUser.queryOptions(postId, {
      enabled: signedIn,
      meta: { action: 'Couldn’t load your likes, reposts and bookmarks' },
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
  const bookmark = useMutation({
    ...trpc.post.setBookmark.mutationOptions(),
    meta: { action: 'Your bookmark wasn’t saved' },
    onSuccess: () => Promise.all([refresh(), queryClient.invalidateQueries(trpc.post.bookmarks.pathFilter())]),
  });
  const [bookmarking, setBookmarking] = useState(false);
  const [quoting, setQuoting] = useState(false);
  // The offer of a note goes away with the post it belongs to.
  const offer = useRef(0);
  useEffect(() => () => dismissToast(offer.current), []);

  const liked = signedIn && (like.isPending ? like.variables.likeState : !!mine.data?.liked);
  const reposted = signedIn && (repost.isPending ? repost.variables.repostState : !!mine.data?.reposted);
  const bookmarked = signedIn && (bookmark.isPending ? bookmark.variables.bookmarked : !!mine.data?.bookmarked);
  const replyCount = stats.data?.replies ?? 0;
  const repostIcon = <RefreshCw size="22px" className={reposted ? 'text-repost' : ''} />;

  return (
    <div className="flex flex-row justify-evenly">
      <button
        type="button"
        aria-label="Like"
        aria-pressed={liked}
        disabled={like.isPending}
        className="cursor-pointer group aria-pressed:text-like"
        onClick={() => (signedIn ? like.mutate({ postId, likeState: !liked }) : promptLogin())}
      >
        <HeartIcon className="size-6 stroke-[1.75] group-aria-pressed:fill-like" />
      </button>
      {signedIn ? (
        <Menu
          label={reposted ? 'Repost or quote (you reposted this)' : 'Repost or quote'}
          className="relative font-sans"
          align="start"
          trigger={<span className="block">{repostIcon}</span>}
        >
          <button
            type="button"
            className={itemClass}
            disabled={repost.isPending}
            onClick={() => repost.mutate({ postId, repostState: !reposted })}
          >
            <RefreshCw className="size-4" /> {reposted ? 'Undo repost' : 'Repost'}
          </button>
          <button type="button" className={itemClass} onClick={() => setQuoting(true)}>
            <Quote className="size-4" /> Quote post
          </button>
        </Menu>
      ) : (
        <button type="button" aria-label="Repost or quote" className="cursor-pointer" onClick={promptLogin}>
          {repostIcon}
        </button>
      )}
      <button
        type="button"
        aria-label={`Reply (${replyCount} so far)`}
        className="flex cursor-pointer items-center gap-2 disabled:cursor-default"
        disabled={!onReply}
        onClick={onReply}
      >
        <MessageSquare size="22px" />
        {replyCount > 0 && <span className="text-muted-foreground">{replyCount}</span>}
      </button>
      <button
        type="button"
        aria-label={bookmarked ? 'Edit bookmark' : 'Bookmark'}
        // Waits to know the current note before offering to edit it.
        disabled={signedIn && (!mine.data || bookmark.isPending)}
        className={`cursor-pointer ${bookmarked ? 'text-primary' : ''}`}
        onClick={() => {
          if (!signedIn) return promptLogin();
          if (bookmarked) return setBookmarking(true);
          // Saved straight away; a note is only offered, so nothing gets in the way.
          bookmark.mutate(
            { postId, bookmarked: true },
            {
              onSuccess: () => {
                offer.current = toast.ask('Bookmarked. Add a note?', {
                  label: 'Add a note',
                  run: () => setBookmarking(true),
                });
              },
            },
          );
        }}
      >
        <Bookmark size="22px" className={bookmarked ? 'fill-current' : ''} />
      </button>

      {bookmarking && (
        <BookmarkDialog
          note={mine.data?.note ?? ''}
          saving={bookmark.isPending}
          onClose={() => setBookmarking(false)}
          onSave={(note) =>
            bookmark.mutate({ postId, bookmarked: true, note }, { onSuccess: () => setBookmarking(false) })
          }
          onRemove={() => bookmark.mutate({ postId, bookmarked: false }, { onSuccess: () => setBookmarking(false) })}
        />
      )}
      {quoting && <QuoteDrawer post={post} onClose={() => setQuoting(false)} />}
    </div>
  );
}
