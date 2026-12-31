import { toast } from '@/components/ui/toast';
import { authClient, queryClient, trpc } from './backend';

export async function signOut() {
  const { error } = await authClient.signOut().catch((error: Error) => ({ error }));
  if (error) {
    toast.error(`You’re still signed in: ${error.message || 'the server can’t be reached'}. Please try again.`);
    return;
  }
  // What can be seen depends on who is asking, so drop this person's answers and fetch public ones.
  queryClient.removeQueries(trpc.book.pathFilter());
  queryClient.removeQueries(trpc.account.pathFilter());
  void queryClient.resetQueries(trpc.post.pathFilter());
  void queryClient.resetQueries(trpc.user.pathFilter());
  toast('Signed out');
}
