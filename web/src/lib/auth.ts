import { toast } from '@/components/ui/toast';
import { authClient, queryClient, trpc } from './backend';

export async function signOut() {
  const { error } = await authClient.signOut().catch((error: Error) => ({ error }));
  if (error) {
    toast.error(`You’re still signed in: ${error.message || 'the server can’t be reached'}. Please try again.`);
    return;
  }
  // Forget only what belonged to this person; the public feed stays.
  queryClient.removeQueries(trpc.post.interactions.byUser.pathFilter());
  queryClient.removeQueries(trpc.book.pathFilter());
  toast('Signed out');
}
