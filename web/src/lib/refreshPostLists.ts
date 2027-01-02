import { queryClient, trpc } from './backend';

/**
 * Reloads every list a changed or deleted post could be in. Leaves out the likes and counts under each post,
 * because asking for those of a post that was just deleted would fail.
 */
export function refreshPostLists() {
  for (const list of [
    trpc.post.get,
    trpc.post.timeline,
    trpc.post.explore,
    trpc.post.bookmarks,
    trpc.post.fetchReplies,
    trpc.user.posts,
    trpc.user.replies,
    trpc.user.likes,
  ]) {
    void queryClient.invalidateQueries(list.pathFilter());
  }
}
