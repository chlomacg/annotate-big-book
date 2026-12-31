import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { PortableTextBlock } from '@portabletext/editor';
import { ArrowLeft, X } from 'lucide-react';
import { authClient, queryClient, trpc } from '@/lib/backend';
import { trimPortableTextBlocks } from '@/lib/utils';
import { Post, type PostData } from '../Post';
import { InteractionButtons } from '../PostInteractionButtons';
import { PostEditor } from '../post-editor/PostEditor';
import { PostSkeletons } from '../PostSkeleton';
import { LoadError } from '../LoadError';
import { describeError } from '@/lib/errors';

/** A bottom drawer with one post, a reply editor and the replies. Replies can be opened in turn. */
export function ThreadDrawer({
  post,
  onClose,
  promptLogin,
}: {
  post: PostData;
  onClose: () => void;
  promptLogin: () => void;
}) {
  const [trail, setTrail] = useState([post]);
  const current = trail[trail.length - 1];
  const signedIn = !!authClient.useSession().data;

  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  // The sign-in box can't appear above an open drawer, so close it first. Drafts are kept.
  const closeAndPromptLogin = () => {
    onClose();
    promptLogin();
  };

  const stepClass = 'cursor-pointer rounded-lg p-2 hover:bg-secondary';

  return (
    <dialog
      ref={dialog}
      // Dialogs opened from inside the drawer (quote picker, quote viewer) also send these events up.
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label="Replies"
      className="mx-auto mt-auto mb-0 h-[calc(100dvh-0.5rem)] max-h-none w-full max-w-2xl overflow-hidden rounded-t-2xl border border-border bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/50 open:animate-slide-up motion-reduce:animate-none"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 border-b border-border px-3 py-2">
          {trail.length > 1 && (
            <button type="button" aria-label="Back" className={stepClass} onClick={() => setTrail(trail.slice(0, -1))}>
              <ArrowLeft className="size-5" />
            </button>
          )}
          <h2 className="flex-1 px-2 font-semibold">Replies</h2>
          <button type="button" aria-label="Close" className={stepClass} onClick={onClose}>
            <X className="size-5" />
          </button>
        </header>

        {/* Keyed by post, so each one gets its own editor, draft and messages. */}
        <Thread
          key={current.id}
          post={current}
          signedIn={signedIn}
          promptLogin={closeAndPromptLogin}
          openReply={(reply) => setTrail([...trail, reply])}
        />
      </div>
    </dialog>
  );
}

function Thread({
  post,
  signedIn,
  promptLogin,
  openReply,
}: {
  post: PostData;
  signedIn: boolean;
  promptLogin: () => void;
  openReply: (reply: PostData) => void;
}) {
  const [error, setError] = useState('');
  const replies = useQuery(trpc.post.fetchReplies.queryOptions(post.id, { meta: { inline: true } }));
  const reply = useMutation(trpc.post.reply.mutationOptions({ meta: { inline: true } }));

  const sendReply = async (body: PortableTextBlock[]) => {
    setError('');
    if (trimPortableTextBlocks(body).length === 0) {
      setError('Your reply is empty. Write something or add a quote first.');
      return false;
    }
    try {
      await reply.mutateAsync({ parentId: post.id, body });
    } catch (error) {
      setError(`Your reply wasn’t sent, but your draft is saved. ${describeError(error)}`);
      return false;
    }
    void queryClient.invalidateQueries({ queryKey: trpc.post.fetchReplies.queryKey(post.id) });
    void queryClient.invalidateQueries({ queryKey: trpc.post.interactions.getStats.queryKey(post.id) });
    return true;
  };

  // Start with the editor near the top; the post being answered is just above it.
  const scroller = useRef<HTMLDivElement>(null);
  const editorArea = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A frame later, once the drawer has opened and has a size.
    const frame = requestAnimationFrame(() => {
      if (!scroller.current || !editorArea.current) return;
      const offset = editorArea.current.getBoundingClientRect().top - scroller.current.getBoundingClientRect().top;
      scroller.current.scrollTop += offset - 8;
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
      <div className="flex flex-col gap-6 py-4">
        <Post postData={post} />
        <InteractionButtons postId={post.id} promptLogin={promptLogin} />
      </div>

      {/* At least a screenful, so there's always room to scroll the editor to the top. */}
      <div ref={editorArea} className="min-h-full pb-8">
        {signedIn ? (
          <PostEditor
            sendPost={sendReply}
            draftKey={`reply-draft:${post.id}`}
            submitLabel="Reply"
            placeholder="Write your reply…"
            compact
          />
        ) : (
          <button type="button" className="w-full cursor-pointer rounded-lg bg-muted py-3" onClick={promptLogin}>
            Sign in to reply
          </button>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="mt-4 divide-y divide-border border-t border-border">
          {replies.error && (
            <LoadError
              what="Replies couldn’t be loaded"
              error={replies.error}
              retry={replies.refetch}
              retrying={replies.isFetching}
            />
          )}
          {!replies.data && <PostSkeletons count={2} />}
          {replies.data?.length === 0 && <p className="py-4 text-muted-foreground">No replies yet.</p>}
          {replies.data?.map((data) => (
            <div className="flex flex-col gap-6 py-4" key={data.id}>
              <Post postData={data} />
              <InteractionButtons postId={data.id} promptLogin={promptLogin} onReply={() => openReply(data)} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
