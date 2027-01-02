import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { PortableTextBlock } from '@portabletext/editor';
import { ArrowLeft, ChevronDown, X } from 'lucide-react';
import { authClient, queryClient, trpc } from '@/lib/backend';
import { trimPortableTextBlocks } from '@/lib/utils';
import { Post, type PostData } from '../Post';
import type { PostChange } from '../PostMenu';
import { InteractionButtons } from '../PostInteractionButtons';
import { PostEditor } from '../post-editor/PostEditor';
import { PostSkeletons } from '../PostSkeleton';
import { LoadError } from '../LoadError';
import { describeError } from '@/lib/errors';
import { Drawer } from '../ui/Dialog';
import { OpenThread } from '@/lib/hooks/useOpenThread';

/**
 * A bottom drawer with one post, its replies, and a reply editor that stays minimized at the bottom
 * until a comment button asks for it. Replies can be opened in turn.
 */
export function ThreadDrawer({
  post,
  replying,
  onClose,
  promptLogin,
}: {
  post: PostData;
  /** Start with the reply editor open. */
  replying: boolean;
  onClose: () => void;
  promptLogin: () => void;
}) {
  const [trail, setTrail] = useState([{ post, replying }]);
  const current = trail[trail.length - 1];
  const signedIn = !!authClient.useSession().data;
  // Going back shows the earlier post with its editor minimized.
  const open = (next: PostData, replying: boolean) =>
    setTrail([...trail.map((step) => ({ ...step, replying: false })), { post: next, replying }]);

  /** Shows an edit to the open post, and wherever an earlier post in the trail quotes it. */
  const applyEdit = (change: PostChange) => {
    const { id } = current.post;
    const update = (post: PostData): PostData => ({
      ...post,
      ...(post.id === id ? change : {}),
      quoted: post.quoted?.id === id ? { ...post.quoted, ...change } : post.quoted,
    });
    setTrail((trail) => trail.map((step) => ({ ...step, post: update(step.post) })));
  };
  /** Goes back to the post before the deleted one, or closes the drawer. */
  const leaveDeleted = () => {
    const { id } = current.post;
    const rest = trail
      .filter(({ post }) => post.id !== id)
      .map((step) => (step.post.quoted?.id === id ? { ...step, post: { ...step.post, quoted: null } } : step));
    if (rest.length) setTrail(rest);
    else onClose();
  };

  // The sign-in box can't appear above an open drawer, so close it first. Drafts are kept.
  const closeAndPromptLogin = () => {
    onClose();
    promptLogin();
  };

  const stepClass = 'cursor-pointer rounded-lg p-2 hover:bg-secondary';

  return (
    <Drawer label="Replies" onClose={onClose}>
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

      <OpenThread value={(next) => open(next, false)}>
        {/* Keyed by post, so each one gets its own editor, draft and messages. */}
        <Thread
          key={current.post.id}
          post={current.post}
          replying={current.replying}
          signedIn={signedIn}
          promptLogin={closeAndPromptLogin}
          openReply={(reply) => open(reply, true)}
          onEdited={applyEdit}
          onDeleted={leaveDeleted}
        />
      </OpenThread>
    </Drawer>
  );
}

function Thread({
  post,
  replying,
  signedIn,
  promptLogin,
  openReply,
  onEdited,
  onDeleted,
}: {
  post: PostData;
  replying: boolean;
  signedIn: boolean;
  promptLogin: () => void;
  openReply: (reply: PostData) => void;
  onEdited: (change: PostChange) => void;
  onDeleted: () => void;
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
    void queryClient.invalidateQueries(trpc.user.replies.pathFilter());
    void queryClient.invalidateQueries({ queryKey: trpc.post.interactions.getStats.queryKey(post.id) });
    setComposing(0);
    return true;
  };

  // 0 while the editor is minimized. Counts up so that asking again focuses it again.
  const [composing, setComposing] = useState(0);
  const compose = () => (signedIn ? setComposing((n) => n + 1) : promptLogin());
  const startOpen = useRef(replying && signedIn);
  useEffect(() => {
    if (!startOpen.current) return;
    // A frame later, once the drawer has opened and can take focus.
    const frame = requestAnimationFrame(() => setComposing(1));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
        <div className="flex flex-col gap-6 py-4">
          <Post postData={post} onEdited={onEdited} onDeleted={onDeleted} />
          <InteractionButtons post={post} promptLogin={promptLogin} onReply={compose} />
        </div>

        <div className="divide-y divide-border border-t border-border pb-8">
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
              <InteractionButtons post={data} promptLogin={promptLogin} onReply={() => openReply(data)} />
            </div>
          ))}
        </div>
      </div>

      <div className="max-h-[70%] shrink-0 overflow-y-auto overscroll-contain border-t border-border px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {!composing && (
          <button
            type="button"
            className="w-full cursor-pointer rounded-lg bg-muted px-4 py-3 text-left text-muted-foreground"
            onClick={compose}
          >
            {signedIn ? 'Write your reply…' : 'Sign in to reply'}
          </button>
        )}
        {signedIn && (
          // Hidden rather than removed, so minimizing keeps the undo history and any reply being sent.
          <div hidden={!composing}>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-semibold">Your reply</span>
              <button
                type="button"
                aria-label="Minimize reply"
                className="cursor-pointer rounded-lg p-1 hover:bg-secondary"
                onClick={() => setComposing(0)}
              >
                <ChevronDown className="size-5" />
              </button>
            </div>
            <PostEditor
              sendPost={sendReply}
              draftKey={`reply-draft:${post.id}`}
              submitLabel="Reply"
              placeholder="Write your reply…"
              compact
              focusRequest={composing}
            />
          </div>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </>
  );
}
