import { CloseButton } from '@headlessui/react';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Ellipsis, Link, Pencil, Trash2 } from 'lucide-react';
import { queryClient, trpc } from '@/lib/backend';
import { postPath } from '@/lib/paths';
import { refreshPostLists } from '@/lib/refreshPostLists';
import type { PostData } from './Post';
import { EditDrawer } from './timeline/EditDrawer';
import { Button } from './ui/Button';
import { Modal } from './ui/Dialog';
import { Menu } from './ui/Menu';
import { toast } from './ui/toast';

export type PostChange = Pick<PostData, 'content' | 'edited_at'>;

const itemClass =
  'flex w-full cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap hover:bg-muted';

/** The "…" menu on a post. Only its author can edit or delete it. */
export function PostMenu({
  post,
  mine,
  onEdited,
  onDeleted,
}: {
  post: PostData;
  mine: boolean;
  onEdited?: (change: PostChange) => void;
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null);
  const close = () => setOpen(null);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + postPath(post.id));
      toast('Link copied.');
    } catch {
      toast.error('The link couldn’t be copied: your browser didn’t allow it.');
    }
  };

  const remove = useMutation({
    ...trpc.post.delete.mutationOptions(),
    meta: { action: 'Your post wasn’t deleted' },
    onSuccess: () => {
      // First, so nothing asks again for the replies of a post that's gone.
      queryClient.removeQueries({ queryKey: trpc.post.fetchReplies.queryKey(post.id) });
      close();
      onDeleted?.();
      refreshPostLists();
      if (post.parent_id) {
        void queryClient.invalidateQueries({ queryKey: trpc.post.interactions.getStats.queryKey(post.parent_id) });
      }
      toast('Post deleted.');
    },
  });

  return (
    <>
      <Menu
        label="Post options"
        className="relative font-sans"
        trigger={<Ellipsis className="size-5 text-muted-foreground" />}
      >
        <CloseButton className={itemClass} onClick={copyLink}>
          <Link className="size-4" /> Copy link
        </CloseButton>
        {mine && (
          <>
            <CloseButton className={itemClass} onClick={() => setOpen('edit')}>
              <Pencil className="size-4" /> Edit
            </CloseButton>
            <CloseButton className={itemClass} onClick={() => setOpen('delete')}>
              <Trash2 className="size-4" /> Delete
            </CloseButton>
          </>
        )}
      </Menu>
      {open === 'edit' && <EditDrawer post={post} onEdited={onEdited} onClose={close} />}
      {open === 'delete' && (
        <Modal title="Delete this post?" onClose={close}>
          <p className="text-sm">This can’t be undone. Other people’s replies and quote posts will stay.</p>
          <div className="flex items-center justify-end gap-4">
            <button type="button" className="cursor-pointer text-sm underline" onClick={close}>
              Cancel
            </button>
            <Button disabled={remove.isPending} onClick={() => remove.mutate(post.id)}>
              {remove.isPending ? 'Deleting…' : 'Delete'}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
