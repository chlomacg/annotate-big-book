import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { PortableTextBlock } from '@portabletext/editor';
import { X } from 'lucide-react';
import { trpc } from '@/lib/backend';
import { describeError } from '@/lib/errors';
import { refreshPostLists } from '@/lib/refreshPostLists';
import { trimPortableTextBlocks } from '@/lib/utils';
import type { PostData } from '../Post';
import type { PostChange } from '../PostMenu';
import { PostEditor } from '../post-editor/PostEditor';
import { Drawer } from '../ui/Dialog';
import { toast } from '../ui/toast';

/** Changes the text of one of your own posts. */
export function EditDrawer({
  post,
  onEdited,
  onClose,
}: {
  post: PostData;
  onEdited?: (change: PostChange) => void;
  onClose: () => void;
}) {
  const [error, setError] = useState('');
  const edit = useMutation(trpc.post.edit.mutationOptions({ meta: { inline: true } }));

  const save = async (body: PortableTextBlock[]) => {
    setError('');
    if (trimPortableTextBlocks(body).length === 0) {
      setError('Your post is empty. Write something, or delete the post instead.');
      return false;
    }
    try {
      const change = (await edit.mutateAsync({ postId: post.id, body })) as PostChange;
      onEdited?.(change);
    } catch (error) {
      setError(`Your changes weren’t saved to the post, but they’re kept here as a draft. ${describeError(error)}`);
      return false;
    }
    refreshPostLists();
    toast('Changes saved.');
    onClose();
    return true;
  };

  return (
    <Drawer label="Edit post" onClose={onClose}>
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <h2 className="flex-1 px-2 font-semibold">Edit post</h2>
        <button type="button" aria-label="Close" className="cursor-pointer rounded-lg p-2" onClick={onClose}>
          <X className="size-5" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        <PostEditor
          sendPost={save}
          original={post.content}
          onDiscard={onClose}
          draftKey={`edit-draft:${post.id}`}
          submitLabel="Save"
          compact
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </Drawer>
  );
}
