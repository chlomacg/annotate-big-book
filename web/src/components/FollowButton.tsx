import { useMutation } from '@tanstack/react-query';
import { authClient, queryClient, trpc } from '@/lib/backend';
import { usePromptLogin } from '@/lib/hooks/usePromptLogin';

/** Follow, unfollow, or ask to follow a private account. Draws nothing for yourself. */
export function FollowButton({
  userId,
  name,
  followed,
  requested,
}: {
  userId: string;
  name: string;
  followed: boolean;
  requested: boolean;
}) {
  const me = authClient.useSession().data?.user;
  const promptLogin = usePromptLogin();
  const follow = useMutation({
    ...trpc.user.setFollow.mutationOptions(),
    meta: { action: 'Your change to who you follow wasn’t saved' },
    // Following changes what you're allowed to see. Waited for, so the button doesn't flick back.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries(trpc.user.pathFilter()),
        queryClient.invalidateQueries(trpc.post.pathFilter()),
      ]),
  });

  if (me?.id === userId) return null;
  const on = follow.isPending ? follow.variables.following : followed || requested;
  const label = !on ? 'Follow' : followed ? 'Unfollow' : requested ? 'Requested' : 'Saving…';

  return (
    <button
      type="button"
      aria-label={label === 'Requested' ? `Cancel your request to follow ${name}` : `${label} ${name}`}
      disabled={follow.isPending}
      onClick={() =>
        me
          ? follow.mutate({ userId, following: !on })
          : promptLogin({ message: 'Please sign in to follow', description: `Then you can follow ${name}` })()
      }
      className={`cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold disabled:opacity-60 ${
        on ? 'border-input hover:bg-muted' : 'border-primary bg-primary text-primary-foreground'
      }`}
    >
      {label}
    </button>
  );
}
