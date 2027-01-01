import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { PortableTextBlock } from '@portabletext/editor';
import { X } from 'lucide-react';
import { queryClient, trpc } from '@/lib/backend';
import { describeError } from '@/lib/errors';
import { OpenThread } from '@/lib/hooks/useOpenThread';
import { trimPortableTextBlocks } from '@/lib/utils';
import { QuotedPost, type PostData } from '../Post';
import { PostEditor } from '../post-editor/PostEditor';
import { Drawer } from '../ui/Dialog';
import { toast } from '../ui/toast';

/** Writes a new post that carries someone else's (or your own) underneath. */
export function QuoteDrawer({ post, onClose }: { post: PostData; onClose: () => void }) {
  const [error, setError] = useState('');
  const quote = useMutation(trpc.post.quote.mutationOptions({ meta: { inline: true } }));

  const send = async (body: PortableTextBlock[]) => {
    setError('');
    if (trimPortableTextBlocks(body).length === 0) {
      setError('Add a few words of your own, or use Repost to share it as it is.');
      return false;
    }
    try {
      await quote.mutateAsync({ postId: post.id, body });
    } catch (error) {
      setError(`Your post wasn’t sent, but your draft is saved. ${describeError(error)}`);
      return false;
    }
    void queryClient.invalidateQueries(trpc.post.pathFilter());
    void queryClient.invalidateQueries(trpc.user.posts.pathFilter());
    toast('Post sent!');
    onClose();
    return true;
  };

  return (
    <Drawer label="Quote post" onClose={onClose}>
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <h2 className="flex-1 px-2 font-semibold">Quote post</h2>
        <button type="button" aria-label="Close" className="cursor-pointer rounded-lg p-2" onClick={onClose}>
          <X className="size-5" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <PostEditor
          sendPost={send}
          draftKey={`quote-draft:${post.id}`}
          placeholder="Say something about this post…"
          compact
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <OpenThread value={null}>
          <QuotedPost post={post} />
        </OpenThread>
      </div>
    </Drawer>
  );
}
