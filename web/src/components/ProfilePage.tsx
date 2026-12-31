import { useEffect } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Lock } from 'lucide-react';
import { moreOf } from '@/lib/more';
import { profilePath } from '@/lib/paths';
import { FollowButton } from './FollowButton';
import { FEED_PATH } from '../../../api/src/shared/routing';
import { authClient, trpc } from '@/lib/backend';
import { usePromptLogin } from '@/lib/hooks/usePromptLogin';
import { useUrlTab } from '@/lib/hooks/useUrlTab';
import { LoadError } from './LoadError';
import { PostList } from './PostList';
import { PostSkeletons } from './PostSkeleton';
import ProfilePicture from './ProfilePicture';
import { Tab, Tabs } from './ui/Tabs';

const PAGE = 50;

export function ProfileRoute() {
  const { handle = '' } = useParams();
  // Keyed, so one person's open drawer and tab don't carry over to the next.
  return <ProfilePage key={handle.toLowerCase()} handle={handle} />;
}

type ListProps = { userId: string; name: string; promptLogin: () => void };

function ProfilePage({ handle }: { handle: string }) {
  useEffect(() => {
    window.scrollTo(0, 0); // braces: newer browsers return a promise here
  }, []);
  const me = authClient.useSession().data?.user;
  const promptLogin = usePromptLogin();
  const tab = useUrlTab('posts');
  const profile = useQuery(trpc.user.profile.queryOptions(handle, { meta: { inline: true } }));

  const back = (
    <Link to={FEED_PATH} className="mb-4 flex w-fit items-center gap-2 text-sm text-muted-foreground hover:underline">
      <ArrowLeft className="size-4" /> Feed
    </Link>
  );

  if (profile.data === null) {
    return (
      <>
        {back}
        <h1 className="text-xl font-bold">No such profile</h1>
        <p>Nobody here goes by @{handle}.</p>
      </>
    );
  }
  if (!profile.data) {
    return (
      <>
        {back}
        {profile.error && (
          <LoadError
            what="This profile couldn’t be loaded"
            error={profile.error}
            retry={profile.refetch}
            retrying={profile.isFetching}
          />
        )}
        <PostSkeletons />
      </>
    );
  }

  const { id, name, followers, following, followedByMe, requestedByMe, pendingRequests, canSee } = profile.data;
  const mine = me?.id === id;
  const askToJoin = promptLogin({ message: 'Please sign in', description: 'Come join the conversation' });
  const listProps = { userId: id, name, promptLogin: askToJoin };
  const follows = `${profilePath(profile.data.handle)}/follows`;

  return (
    <>
      {back}
      <header className="mb-4 flex items-center gap-4">
        <ProfilePicture userId={id} className="size-16" />
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold break-words">{name}</h1>
          <p className="text-muted-foreground">@{profile.data.handle}</p>
          <p className="text-sm text-muted-foreground">
            <Link to={`${follows}?tab=followers`} className="hover:underline">
              <b className="text-foreground">{followers}</b> follower{followers === 1 ? '' : 's'}
            </Link>{' '}
            ·{' '}
            <Link to={`${follows}?tab=following`} className="hover:underline">
              <b className="text-foreground">{following}</b> following
            </Link>
          </p>
        </div>
        {mine ? (
          <Link to="/settings" className="rounded-full border border-input px-4 py-2 text-sm font-semibold">
            Edit
          </Link>
        ) : (
          <FollowButton userId={id} name={name} followed={followedByMe} requested={requestedByMe} />
        )}
      </header>
      {pendingRequests > 0 && (
        <Link to={`${follows}?tab=requests`} className="mb-4 block rounded-md bg-muted px-3 py-2 text-sm underline">
          {pendingRequests} follow request{pendingRequests === 1 ? '' : 's'} waiting
        </Link>
      )}
      {profile.data.private && (
        <p className="mb-4 flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
          <Lock className="size-4 shrink-0" />
          {mine
            ? 'Your account is private: only you and followers you approve can see your posts, likes and reposts.'
            : canSee
              ? 'This account is private. You can see it because you follow it.'
              : requestedByMe
                ? 'This account is private. Your request to follow is waiting for approval.'
                : 'This account is private. Follow to ask to see its posts, likes and reposts.'}
        </p>
      )}
      {canSee && (
        <Tabs label={`${name}’s activity`} {...tab}>
          <Tab id="posts" label="Posts">
            <Posts {...listProps} />
          </Tab>
          <Tab id="replies" label="Replies">
            <Replies {...listProps} />
          </Tab>
          <Tab id="likes" label="Likes">
            <Likes {...listProps} />
          </Tab>
          {mine && (
            <Tab id="bookmarks" label="Bookmarks">
              <Bookmarks promptLogin={askToJoin} />
            </Tab>
          )}
        </Tabs>
      )}
    </>
  );
}

function Bookmarks({ promptLogin }: { promptLogin: () => void }) {
  const query = useInfiniteQuery(
    trpc.post.bookmarks.infiniteQueryOptions(
      { limit: 20 },
      { getNextPageParam: (last) => last.nextCursor, meta: { inline: true } },
    ),
  );
  return (
    <PostList
      query={{ ...query, data: query.data?.pages.flatMap((page) => page.items) }}
      more={moreOf(query)}
      what="Your bookmarks couldn’t be loaded"
      empty="Nothing saved yet. Use the bookmark button under any post."
      promptLogin={promptLogin}
    />
  );
}

function Posts({ userId, name, promptLogin }: ListProps) {
  const query = useQuery(trpc.user.posts.queryOptions({ userId, limit: PAGE }, { meta: { inline: true } }));
  return (
    <PostList
      query={query}
      what="These posts couldn’t be loaded"
      empty={`${name} hasn’t posted yet.`}
      promptLogin={promptLogin}
    />
  );
}

function Replies({ userId, name, promptLogin }: ListProps) {
  const query = useQuery(trpc.user.replies.queryOptions({ userId, limit: PAGE }, { meta: { inline: true } }));
  return (
    <PostList
      query={query}
      what="These replies couldn’t be loaded"
      empty={`${name} hasn’t replied to anything yet.`}
      promptLogin={promptLogin}
    />
  );
}

function Likes({ userId, name, promptLogin }: ListProps) {
  const query = useQuery(trpc.user.likes.queryOptions({ userId, limit: PAGE }, { meta: { inline: true } }));
  return (
    <PostList
      query={query}
      what="These likes couldn’t be loaded"
      empty={`${name} hasn’t liked anything yet.`}
      promptLogin={promptLogin}
    />
  );
}
