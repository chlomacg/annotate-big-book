import { useEffect } from 'react';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { authClient, queryClient, trpc } from '@/lib/backend';
import { useUrlTab } from '@/lib/hooks/useUrlTab';
import { moreOf } from '@/lib/more';
import { profilePath } from '@/lib/paths';
import { FollowButton } from './FollowButton';
import { LoadError } from './LoadError';
import { PostSkeletons } from './PostSkeleton';
import ProfilePicture from './ProfilePicture';
import { LoadMore } from './ui/LoadMore';
import { Tab, Tabs } from './ui/Tabs';
import { Button } from './ui/Button';

/** Who someone follows and who follows them, at /u/:handle/follows. */
export function FollowsPage() {
  const { handle = '' } = useParams();
  const tab = useUrlTab('followers');
  const profile = useQuery(trpc.user.profile.queryOptions(handle, { meta: { inline: true } }));
  const me = authClient.useSession().data?.user;
  const mine = !!profile.data && profile.data.id === me?.id;
  useEffect(() => {
    window.scrollTo(0, 0); // braces: newer browsers return a promise here
  }, []);

  return (
    <>
      <Link
        to={profilePath(handle)}
        className="mb-4 flex w-fit items-center gap-2 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" /> @{handle}
      </Link>
      {profile.data === null ? (
        <p>Nobody here goes by @{handle}.</p>
      ) : !profile.data ? (
        <>
          {profile.error && (
            <LoadError
              what="This list couldn’t be loaded"
              error={profile.error}
              retry={profile.refetch}
              retrying={profile.isFetching}
            />
          )}
          <PostSkeletons count={2} />
        </>
      ) : (
        <>
          <h1 className="mb-4 text-xl font-bold break-words">{profile.data.name}</h1>
          <Tabs label="Followers and following" {...tab}>
            <Tab id="followers" label="Followers">
              <People userId={profile.data.id} kind="followers" empty="No followers yet." removable={mine} />
            </Tab>
            <Tab id="following" label="Following">
              <People userId={profile.data.id} kind="following" empty="Not following anyone yet." />
            </Tab>
            {mine && (
              <Tab
                id="requests"
                label={profile.data.pendingRequests ? `Requests (${profile.data.pendingRequests})` : 'Requests'}
              >
                <Requests />
              </Tab>
            )}
          </Tabs>
        </>
      )}
    </>
  );
}

type Person = { id: string; handle: string; name: string };

/** A paged column of people, each with whatever buttons the list needs. */
function PeopleList({
  query,
  people,
  empty,
  actions,
}: {
  query: Parameters<typeof moreOf>[0] & { isError: boolean; refetch: () => unknown; error: { message: string } | null };
  people: Person[] | undefined;
  empty: string;
  actions: (person: Person) => React.ReactNode;
}) {
  return (
    <div>
      {query.error && !query.isFetchNextPageError && (
        <LoadError
          what="This list couldn’t be loaded"
          error={query.error}
          retry={query.refetch}
          retrying={query.isFetching}
        />
      )}
      {!people && <PostSkeletons count={2} />}
      {people?.length === 0 && <p className="py-4 text-muted-foreground">{empty}</p>}
      <ul className="divide-y divide-border">
        {people?.map((person) => (
          <li key={person.id} className="flex items-center gap-3 py-3">
            <ProfilePicture userId={person.id} />
            <Link to={profilePath(person.handle)} className="min-w-0 flex-1 hover:underline">
              <span className="block truncate text-sm font-bold">{person.name}</span>
              <span className="block truncate text-xs text-muted-foreground">@{person.handle}</span>
            </Link>
            {actions(person)}
          </li>
        ))}
      </ul>
      {!!people?.length && <LoadMore {...moreOf(query)} />}
    </div>
  );
}

const quietButton =
  'cursor-pointer rounded-full border border-input px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-60';

function People({
  userId,
  kind,
  empty,
  removable = false,
}: {
  userId: string;
  kind: 'followers' | 'following';
  empty: string;
  /** On your own followers list. */
  removable?: boolean;
}) {
  const query = useInfiniteQuery(
    trpc.user.connections.infiniteQueryOptions(
      { userId, kind, limit: 30 },
      { getNextPageParam: (last) => last.nextCursor, meta: { inline: true } },
    ),
  );
  const people = query.data?.pages.flatMap((page) => page.items);
  const state = new Map(people?.map((person) => [person.id, person]));
  const remove = useMutation({
    ...trpc.user.removeFollower.mutationOptions(),
    meta: { action: 'That follower wasn’t removed' },
    onSuccess: () => queryClient.invalidateQueries(trpc.user.pathFilter()),
  });

  return (
    <PeopleList
      query={query}
      people={people}
      empty={empty}
      actions={(person) => (
        <>
          {removable && (
            <button
              type="button"
              aria-label={`Remove ${person.name} from your followers`}
              className={quietButton}
              disabled={remove.isPending}
              onClick={() => remove.mutate({ userId: person.id })}
            >
              Remove
            </button>
          )}
          <FollowButton
            userId={person.id}
            name={person.name}
            followed={state.get(person.id)!.followedByMe}
            requested={state.get(person.id)!.requestedByMe}
          />
        </>
      )}
    />
  );
}

/** Only ever your own: who is waiting for you to say yes. */
function Requests() {
  const query = useInfiniteQuery(
    trpc.user.requests.infiniteQueryOptions(
      { limit: 30 },
      { getNextPageParam: (last) => last.nextCursor, meta: { inline: true } },
    ),
  );
  const respond = useMutation({
    ...trpc.user.respondToRequest.mutationOptions(),
    meta: { action: 'Your answer wasn’t saved' },
    onSuccess: () => queryClient.invalidateQueries(trpc.user.pathFilter()),
  });

  return (
    <PeopleList
      query={query}
      people={query.data?.pages.flatMap((page) => page.items)}
      empty="No one is waiting."
      actions={(person) => (
        <>
          <button
            type="button"
            aria-label={`Decline ${person.name}`}
            className={quietButton}
            disabled={respond.isPending}
            onClick={() => respond.mutate({ userId: person.id, accept: false })}
          >
            Decline
          </button>
          <Button
            aria-label={`Approve ${person.name}`}
            className="rounded-full"
            disabled={respond.isPending}
            onClick={() => respond.mutate({ userId: person.id, accept: true })}
          >
            Approve
          </Button>
        </>
      )}
    />
  );
}
