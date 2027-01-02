import { initTRPC, TRPCError } from '@trpc/server';
import z from 'zod';
import { db } from './db';
import superjson from 'superjson';
import { sql } from 'kysely';
import { type ChangeFieldIn, json, type Simplify } from './util';
import { type PortableTextBlock } from '@portabletext/editor';
import { auth } from './auth';
import { type CreateExpressContextOptions } from '@trpc/server/adapters/express';
import { fromNodeHeaders } from 'better-auth/node';
import { parseDisplayName, parseHandle } from './shared/profile';
import { verifyPost } from '../../web/src/lib/post-editor/verify';
import { books } from './books';

// created for each request
export async function createContext({ req, res }: CreateExpressContextOptions) {
  const headers = fromNodeHeaders(req.headers);
  const session = await auth.api.getSession({ headers });

  return {
    req,
    res,
    user: session?.user,
    session: session?.session,
  };
}
type Context = Awaited<ReturnType<typeof createContext>>;
const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    // Unexpected failures can carry database details: keep those in the server log only.
    if (error.code === 'INTERNAL_SERVER_ERROR') {
      return {
        ...shape,
        message: 'The server hit an unexpected problem (500). Try again in a moment.',
        data: { ...shape.data, stack: undefined },
      };
    }
    if (error.cause instanceof z.ZodError) {
      const problems = error.cause.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`);
      return { ...shape, message: `The request was invalid. ${problems.join('; ')}` };
    }
    return shape;
  },
});

const ONBOARDING_REQUIRED = 'Finish setting up your profile before doing that.';
const SIGN_IN_REQUIRED = 'You’re not signed in, or your session has ended. Sign in and try again.';
const ALREADY_ONBOARDED = 'Your profile is already set up.';
const NO_SUCH_POST = 'That post doesn’t exist or is no longer visible.';
const NOT_YOUR_POST = 'That post doesn’t exist, or isn’t yours to change.';

// Signed-out visitors and onboarded users. Signed-in users who haven't finished onboarding are refused.
export const publicProcedure = t.procedure.use(async function isNotMidOnboarding(opts) {
  if (opts.ctx.user && !opts.ctx.user.onboarded) {
    throw new TRPCError({ code: 'FORBIDDEN', message: ONBOARDING_REQUIRED });
  }
  return opts.next();
});

// procedure that asserts that the user is logged in and onboarded
export const authedProcedure = publicProcedure.use(async function isAuthed(opts) {
  const { user } = opts.ctx;
  // `ctx.user` is nullable
  if (!user) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: SIGN_IN_REQUIRED });
  }
  const { username } = user;
  if (!username) {
    throw new TRPCError({ code: 'FORBIDDEN', message: ONBOARDING_REQUIRED });
  }

  return opts.next({
    ctx: {
      user: { ...user, username },
    },
  });
});

// only for signed-in users who still need to onboard
const onboardingProcedure = t.procedure.use(async function needsOnboarding(opts) {
  const { user } = opts.ctx;
  if (!user) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: SIGN_IN_REQUIRED });
  }
  if (user.onboarded) {
    throw new TRPCError({ code: 'CONFLICT', message: ALREADY_ONBOARDED });
  }

  return opts.next({ ctx: { user } });
});

const HANDLE_TAKEN = 'That handle is taken.';

function isHandleCollision(error: unknown) {
  const { code, constraint } = error as { code?: string; constraint?: string };
  return code === '23505' && constraint === 'user_username_unique';
}

// Only the outer shape. `verifyPost` checks everything inside.
const portableTextValidator = z.array(z.any());

/*
 * Privacy: a private account's posts, likes and reposts go only to their owner and the followers they
 * approved. Every query that returns posts or counts engagement starts from these helpers, with the
 * signed-in person as `viewer`.
 */

/** The `user` row under this alias is public, is the person asking, or has let them follow. */
const openTo = (viewer: string | null, alias: 'user' | 'parent_author' | 'actor') => {
  const id = sql.ref(`${alias}.id`);
  return sql<boolean>`(
    NOT ${sql.ref(`${alias}.private`)}
    OR ${id} = ${viewer ?? ''}
    OR EXISTS (SELECT 1 FROM follow allowed WHERE allowed.follower_id = ${viewer ?? ''} AND allowed.followee_id = ${id})
  )`;
};

/** Posts with their author's public identity. Deleted posts, and authors who haven't onboarded, are left out. */
const visiblePosts = (viewer: string | null) =>
  db
    .selectFrom('post')
    .innerJoin('user', 'user.id', 'post.author_id')
    .leftJoin('post as parent', (join) =>
      join.onRef('parent.id', '=', 'post.parent_id').on('parent.deleted_at', 'is', null),
    )
    .leftJoin('user as parent_author', (join) =>
      join
        .onRef('parent_author.id', '=', 'parent.author_id')
        .on('parent_author.onboarded', '=', true)
        .on(openTo(viewer, 'parent_author')),
    )
    .where('post.deleted_at', 'is', null)
    .where('user.onboarded', '=', true)
    .where(openTo(viewer, 'user'))
    .select([
      'post.id',
      'post.author_id',
      'post.parent_id',
      'post.quoted_post_id',
      'post.created_at',
      'post.edited_at',
      'post.content',
      'user.username as author_handle',
      'user.name as author_display_name',
      'parent_author.username as reply_to_handle',
    ])
    // Onboarded users always have a handle (database check constraint).
    .$narrowType<{ author_handle: string }>();

async function requirePost(viewer: string | null, id: string) {
  const post = await visiblePosts(viewer).where('post.id', '=', id).executeTakeFirst();
  if (!post) throw new TRPCError({ code: 'NOT_FOUND', message: NO_SUCH_POST });
}

type StoredPost = Awaited<ReturnType<ReturnType<typeof visiblePosts>['execute']>>[number];
type FeedPost = Simplify<ChangeFieldIn<StoredPost, 'content', PortableTextBlock[]>>;
/** `has_replies` counts only replies this viewer may see. */
type QuotedFeedPost = FeedPost & { has_replies: boolean };
export type FeedItem = FeedPost & {
  reposted_by?: { handle: string; name: string };
  /** On a quote post: the post it quotes, or null if that one can't be shown to this viewer. */
  quoted?: QuotedFeedPost | null;
  /** On the bookmarks list: the viewer's own note. */
  note?: string;
};

/** Attaches the quoted post to each quote post, one level deep. */
async function withQuotes(viewer: string | null, posts: FeedItem[]) {
  const ids = [...new Set(posts.flatMap((post) => post.quoted_post_id ?? []))];
  if (!ids.length) return posts;
  const [found, replies] = await Promise.all([
    visiblePosts(viewer).where('post.id', 'in', ids).execute() as Promise<FeedPost[]>,
    visiblePosts(viewer).clearSelect().where('post.parent_id', 'in', ids).select('post.parent_id').distinct().execute(),
  ]);
  const answered = new Set(replies.map((reply) => reply.parent_id));
  const byId = new Map(found.map((post) => [post.id, { ...post, has_replies: answered.has(post.id) }]));
  return posts.map((post) => (post.quoted_post_id ? { ...post, quoted: byId.get(post.quoted_post_id) ?? null } : post));
}

const pageSize = z.int().min(1).max(100);

// Where the next page starts. The time stays a string: a JS Date would drop its microseconds.
const cursor = z
  .object({ at: z.string().regex(/^\d{4}-\d\d-\d\d [\d:.]+[+-][\d:]+$/), id: z.string().max(200) })
  .nullish();
type Cursor = z.infer<typeof cursor>;
const page = z.object({ limit: pageSize, cursor });

/** Takes one row more than a page, to know whether there is another. */
function paginate<T extends { at: string }>(rows: T[], limit: number, id: (row: T) => string) {
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return { shown, nextCursor: rows.length > limit && last ? { at: last.at, id: id(last) } : null };
}

/** What these people posted and reposted, newest activity first. Each post appears once. */
async function activityOf(
  viewer: string | null,
  authorIds: string[],
  { limit, cursor, replies }: { limit: number; cursor?: Cursor; replies: boolean },
) {
  if (!authorIds.length) return { items: [] as FeedItem[], nextCursor: null };

  // Worked out in the database, so a post can't turn up again on a later page.
  let written = db
    .selectFrom('post')
    .select(['post.id as post_id', 'post.created_at as at', sql<string | null>`NULL`.as('reposter_id')])
    .where('post.author_id', 'in', authorIds);
  // The timeline and the Posts tab leave replies to the Replies tab, but show reposted ones.
  if (!replies) written = written.where('post.parent_id', 'is', null);
  const reposted = db
    .selectFrom('repost')
    .innerJoin('user as actor', 'actor.id', 'repost.reposter_id')
    .select(['repost.post_id', 'repost.created_at as at', 'repost.reposter_id'])
    .where('actor.onboarded', '=', true)
    .where(openTo(viewer, 'actor'))
    .where('repost.reposter_id', 'in', authorIds);

  let query = visiblePosts(viewer)
    .innerJoin(
      db
        .selectFrom(written.unionAll(reposted).as('activity'))
        .distinctOn('post_id')
        .select(['post_id', 'at', 'reposter_id'])
        .orderBy('post_id')
        .orderBy('at', 'desc')
        .as('latest'),
      'latest.post_id',
      'post.id',
    )
    .leftJoin('user as reposter', 'reposter.id', 'latest.reposter_id')
    .select([
      sql<string>`latest.at::text`.as('at'),
      'reposter.username as reposter_handle',
      'reposter.name as reposter',
    ])
    .orderBy('latest.at', 'desc')
    .orderBy('post.id', 'desc')
    .limit(limit + 1);
  if (cursor) query = query.where(sql<boolean>`(latest.at, post.id) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`);

  const { shown, nextCursor } = paginate(await query.execute(), limit, (row) => row.id);
  const items = shown.map(({ at: _at, reposter_handle, reposter, ...post }) => ({
    ...post,
    ...(reposter_handle ? { reposted_by: { handle: reposter_handle, name: reposter! } } : {}),
  })) as FeedItem[];
  return { items: await withQuotes(viewer, items), nextCursor };
}

/** Adds whether the viewer follows, or has asked to follow, each person. */
async function withRequested(
  viewer: string | undefined,
  people: { id: string; handle: string | null; name: string }[],
  followed: Set<string>,
) {
  const ids = people.map((person) => person.id);
  const asked =
    viewer && ids.length
      ? await db
          .selectFrom('follow_request')
          .select('target_id')
          .where('requester_id', '=', viewer)
          .where('target_id', 'in', ids)
          .execute()
      : [];
  const requested = new Set(asked.map((row) => row.target_id));
  return people.map(({ id, handle, name }) => ({
    id,
    handle: handle!,
    name,
    followedByMe: followed.has(id),
    requestedByMe: requested.has(id),
  }));
}

/** Whether this person's posts, likes and reposts may be listed for the viewer. */
async function isOpen(viewer: string | null, userId: string) {
  const found = await db
    .selectFrom('user')
    .select('id')
    .where('id', '=', userId)
    .where('onboarded', '=', true)
    .where(openTo(viewer, 'user'))
    .executeTakeFirst();
  return !!found;
}

/**
 * Explore ranking: engagement from other people, fading with age. A reply counts for more than a
 * repost, and a repost for more than a like. Each replier counts once. Private accounts don't count.
 */
const hotness = sql<number>`(
  1
  + (
    SELECT count(*) FROM "like" l JOIN "user" u ON u.id = l.liker_id AND NOT u.private
    WHERE l.post_id = post.id AND l.liker_id <> post.author_id
  )
  + 2 * (
    SELECT count(*) FROM repost r JOIN "user" u ON u.id = r.reposter_id AND NOT u.private
    WHERE r.post_id = post.id AND r.reposter_id <> post.author_id
  )
  + 3 * (
    SELECT count(DISTINCT c.author_id) FROM post c JOIN "user" u ON u.id = c.author_id AND u.onboarded AND NOT u.private
    WHERE c.parent_id = post.id AND c.author_id <> post.author_id AND c.deleted_at IS NULL
  )
) / power(greatest(extract(epoch FROM now() - post.created_at), 0) / 3600 + 2, 1.5)`;

/** The post's body as it should be stored. Throws if it isn't allowed. */
function checkBody(input: unknown[]) {
  // Store the rebuilt copy, never the client's: quote text comes from our own books.
  const checked = verifyPost(books, { title: '', body: input });
  if (!checked.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: checked.error });
  const { body } = checked.post;
  if (!body.some((b) => b._type !== 'block' || b.children.some((span) => span.text.trim()))) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Your post is empty. Write something or add a quote first.' });
  }
  return body;
}

async function createPost(
  author: { id: string; name: string; username: string },
  input: unknown[],
  links: { parent_id?: string; quoted_post_id?: string } = {},
) {
  const body = checkBody(input);
  const stored = await db
    .insertInto('post')
    .values({
      content: json(body),
      ...links,
      author_id: author.id,
      author_display_name: author.name,
      author_handle: author.username,
    })
    .returning('id')
    .executeTakeFirstOrThrow();

  return stored.id;
}

export const appRouter = t.router({
  post: {
    /** Posts and reposts from the people you follow, and your own. */
    timeline: authedProcedure.input(page).query(async ({ input, ctx }) => {
      const following = await db
        .selectFrom('follow')
        .select('followee_id')
        .where('follower_id', '=', ctx.user.id)
        .execute();
      const authors = [ctx.user.id, ...following.map((f) => f.followee_id)];
      return activityOf(ctx.user.id, authors, { ...input, replies: false });
    }),
    explore: publicProcedure.input(pageSize).query(async ({ input, ctx }) => {
      const viewer = ctx.user?.id ?? null;
      const posts = await visiblePosts(viewer)
        .where('post.parent_id', 'is', null)
        .orderBy(hotness, 'desc')
        .orderBy('post.created_at', 'desc')
        .limit(input)
        .execute();

      return withQuotes(viewer, posts as FeedItem[]);
    }),
    /** One post, or null if it doesn't exist or can't be shown to this viewer. */
    get: publicProcedure.input(z.string().max(200)).query(async ({ input, ctx }) => {
      if (!z.uuidv7().safeParse(input).success) return null; // a mistyped link
      const viewer = ctx.user?.id ?? null;
      const posts = await visiblePosts(viewer).where('post.id', '=', input).execute();
      return (await withQuotes(viewer, posts as FeedItem[]))[0] ?? null;
    }),
    fetchReplies: publicProcedure.input(z.uuidv7()).query(async ({ input, ctx }) => {
      const viewer = ctx.user?.id ?? null;
      await requirePost(viewer, input);
      const replies = await visiblePosts(viewer)
        .where('post.parent_id', '=', input)
        .orderBy('post.created_at', 'asc')
        .limit(200)
        .execute();

      return withQuotes(viewer, replies as FeedItem[]);
    }),
    /** The signed-in person's own bookmarks. There is deliberately no way to ask for anyone else's. */
    bookmarks: authedProcedure.input(page).query(async ({ input: { limit, cursor }, ctx }) => {
      let query = visiblePosts(ctx.user.id)
        .innerJoin('bookmark', 'bookmark.post_id', 'post.id')
        .where('bookmark.user_id', '=', ctx.user.id)
        .select(['bookmark.note', sql<string>`bookmark.created_at::text`.as('at')])
        .orderBy('bookmark.created_at', 'desc')
        .orderBy('post.id', 'desc')
        .limit(limit + 1);
      if (cursor) {
        query = query.where(
          sql<boolean>`(bookmark.created_at, post.id) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)`,
        );
      }
      const { shown, nextCursor } = paginate(await query.execute(), limit, (row) => row.id);
      const items = shown.map(({ at: _at, ...post }) => post) as FeedItem[];
      return { items: await withQuotes(ctx.user.id, items), nextCursor };
    }),
    /** Saves or removes a bookmark. Leaving `note` out keeps whatever note is there. */
    setBookmark: authedProcedure
      .input(z.object({ postId: z.uuidv7(), bookmarked: z.boolean(), note: z.string().trim().max(500).optional() }))
      .mutation(async ({ input: { postId: post_id, bookmarked, note }, ctx }) => {
        const user_id = ctx.user.id;
        if (!bookmarked) {
          await db.deleteFrom('bookmark').where('user_id', '=', user_id).where('post_id', '=', post_id).execute();
          return;
        }
        await requirePost(user_id, post_id);
        await db
          .insertInto('bookmark')
          .values({ user_id, post_id, note: note ?? '' })
          .onConflict((oc) =>
            note === undefined ? oc.doNothing() : oc.columns(['user_id', 'post_id']).doUpdateSet({ note }),
          )
          .execute();
      }),
    interactions: {
      getStats: publicProcedure.input(z.uuidv7()).query(async ({ input: postId, ctx }) => {
        const viewer = ctx.user?.id ?? null;
        await requirePost(viewer, postId);

        // Private accounts' likes and reposts are counted only for themselves.
        const { likes } = await db
          .selectFrom('like')
          .innerJoin('user as actor', 'actor.id', 'like.liker_id')
          .where('post_id', '=', postId)
          .where(openTo(viewer, 'actor'))
          .select(db.fn.countAll<number>().as('likes'))
          .executeTakeFirstOrThrow();
        const { reposts } = await db
          .selectFrom('repost')
          .innerJoin('user as actor', 'actor.id', 'repost.reposter_id')
          .where('post_id', '=', postId)
          .where(openTo(viewer, 'actor'))
          .select(db.fn.countAll<number>().as('reposts'))
          .executeTakeFirstOrThrow();
        const { replies } = await visiblePosts(viewer)
          .clearSelect()
          .where('post.parent_id', '=', postId)
          .select(db.fn.countAll<number>().as('replies'))
          .executeTakeFirstOrThrow();

        // Postgres sends counts as strings.
        return { postId, likes: Number(likes), reposts: Number(reposts), replies: Number(replies) };
      }),
      byUser: authedProcedure.input(z.uuidv7()).query(async (opts) => {
        const { id: userId } = opts.ctx.user;
        const postId = opts.input;

        const liked =
          (await db
            .selectFrom('like')
            .select('liker_id')
            .where('liker_id', '=', userId)
            .where('post_id', '=', postId)
            .executeTakeFirst()) != undefined;
        const reposted =
          (await db
            .selectFrom('repost')
            .select('reposter_id')
            .where('reposter_id', '=', userId)
            .where('post_id', '=', postId)
            .executeTakeFirst()) != undefined;

        const bookmark = await db
          .selectFrom('bookmark')
          .select('note')
          .where('user_id', '=', userId)
          .where('post_id', '=', postId)
          .executeTakeFirst();

        return { postId: opts.input, liked, reposted, bookmarked: !!bookmark, note: bookmark?.note ?? '' };
      }),
    },
    send: authedProcedure.input(portableTextValidator).mutation(({ input, ctx }) => createPost(ctx.user, input)),
    quote: authedProcedure
      .input(z.object({ postId: z.uuidv7(), body: portableTextValidator }))
      .mutation(async ({ input, ctx }) => {
        await requirePost(ctx.user.id, input.postId);
        return createPost(ctx.user, input.body, { quoted_post_id: input.postId });
      }),
    reply: authedProcedure
      .input(z.object({ parentId: z.uuidv7(), body: portableTextValidator }))
      .mutation(async ({ input, ctx }) => {
        await requirePost(ctx.user.id, input.parentId);
        return createPost(ctx.user, input.body, { parent_id: input.parentId });
      }),
    /** Replaces the body of the signed-in person's own post. Saving it unchanged doesn't mark it as edited. */
    edit: authedProcedure
      .input(z.object({ postId: z.uuidv7(), body: portableTextValidator }))
      .mutation(async ({ input, ctx }) => {
        const content = json(checkBody(input.body));
        const edited = await db
          .updateTable('post')
          .set({
            content,
            edited_at: sql<Date | null>`CASE WHEN content = ${content} THEN edited_at ELSE now() END`,
          })
          .where('id', '=', input.postId)
          .where('author_id', '=', ctx.user.id)
          .where('deleted_at', 'is', null)
          .returning(['content', 'edited_at'])
          .executeTakeFirst();
        if (!edited) throw new TRPCError({ code: 'NOT_FOUND', message: NOT_YOUR_POST });
        return edited as { content: PortableTextBlock[]; edited_at: Date | null };
      }),
    /** Erases the signed-in person's own post. Replies to it and posts quoting it stay. */
    delete: authedProcedure.input(z.uuidv7()).mutation(async ({ input: postId, ctx }) => {
      await db.transaction().execute(async (trx) => {
        const { numUpdatedRows } = await trx
          .updateTable('post')
          .set({ content: json([]), deleted_at: new Date() })
          .where('id', '=', postId)
          .where('author_id', '=', ctx.user.id)
          .where('deleted_at', 'is', null)
          .executeTakeFirstOrThrow();
        if (numUpdatedRows === 0n) throw new TRPCError({ code: 'NOT_FOUND', message: NOT_YOUR_POST });
        await trx.deleteFrom('like').where('post_id', '=', postId).execute();
        await trx.deleteFrom('repost').where('post_id', '=', postId).execute();
        await trx.deleteFrom('bookmark').where('post_id', '=', postId).execute();
      });
    }),
    setLikeOnPost: authedProcedure
      .input(
        z.object({
          postId: z.uuidv7(),
          likeState: z.boolean(),
        }),
      )
      .mutation(async (opts) => {
        const { postId: post_id, likeState: liked } = opts.input;
        const liker_id = opts.ctx.user.id;
        if (liked) {
          await requirePost(liker_id, post_id);
          await db
            .insertInto('like')
            .values({
              liker_id,
              post_id,
              created_at: new Date(),
            })
            .onConflict((oc) => oc.doNothing())
            .execute();
        } else {
          await db.deleteFrom('like').where('liker_id', '=', liker_id).where('post_id', '=', post_id).execute();
        }
      }),
    setRepost: authedProcedure
      .input(
        z.object({
          postId: z.uuidv7(),
          repostState: z.boolean(),
        }),
      )
      .mutation(async (opts) => {
        const { postId: post_id, repostState: reposted } = opts.input;
        const reposter_id = opts.ctx.user.id;
        if (reposted) {
          await requirePost(reposter_id, post_id);
          await db
            .insertInto('repost')
            .values({
              reposter_id,
              post_id,
            })
            .onConflict((oc) => oc.doNothing())
            .execute();
        } else {
          await db.deleteFrom('repost').where('reposter_id', '=', reposter_id).where('post_id', '=', post_id).execute();
        }
      }),
  },

  user: {
    getUser: publicProcedure.input(z.string()).query(async ({ input }) => {
      // Public fields only: this row also holds the email address.
      return await db
        .selectFrom('user')
        .select(['id', 'username', 'name'])
        .where('id', '=', input)
        .where('onboarded', '=', true)
        .executeTakeFirst();
    }),
    profile: publicProcedure.input(z.string().max(200)).query(async ({ input, ctx }) => {
      const found = await db
        .selectFrom('user')
        .select(['id', 'username', 'name', 'private'])
        .where('username', '=', input.toLowerCase())
        .where('onboarded', '=', true)
        .executeTakeFirst();
      if (!found) return null;

      const viewer = ctx.user?.id ?? null;
      const count = (table: 'follow' | 'follow_request', column: 'followee_id' | 'follower_id' | 'target_id') =>
        db
          .selectFrom(table)
          .where(sql.ref(column), '=', found.id)
          .select(db.fn.countAll().as('n'))
          .executeTakeFirstOrThrow();
      const [followers, following, mine, asked, waiting] = await Promise.all([
        count('follow', 'followee_id'),
        count('follow', 'follower_id'),
        db
          .selectFrom('follow')
          .select('followee_id')
          .where('follower_id', '=', viewer ?? '')
          .where('followee_id', '=', found.id)
          .executeTakeFirst(),
        db
          .selectFrom('follow_request')
          .select('target_id')
          .where('requester_id', '=', viewer ?? '')
          .where('target_id', '=', found.id)
          .executeTakeFirst(),
        viewer === found.id ? count('follow_request', 'target_id') : undefined,
      ]);

      return {
        id: found.id,
        handle: found.username!,
        name: found.name,
        followers: Number(followers.n),
        following: Number(following.n),
        followedByMe: !!mine,
        requestedByMe: !!asked,
        /** Waiting for approval; only the owner is told. */
        pendingRequests: Number(waiting?.n ?? 0),
        private: found.private,
        canSee: !found.private || viewer === found.id || !!mine,
      };
    }),
    posts: publicProcedure.input(z.object({ userId: z.string(), limit: pageSize })).query(async ({ input, ctx }) => {
      const viewer = ctx.user?.id ?? null;
      if (!(await isOpen(viewer, input.userId))) return [];
      return (await activityOf(viewer, [input.userId], { limit: input.limit, replies: false })).items;
    }),
    replies: publicProcedure.input(z.object({ userId: z.string(), limit: pageSize })).query(async ({ input, ctx }) => {
      const viewer = ctx.user?.id ?? null;
      const replies = await visiblePosts(viewer)
        .where('post.author_id', '=', input.userId)
        .where('post.parent_id', 'is not', null)
        .orderBy('post.created_at', 'desc')
        .limit(input.limit)
        .execute();
      return withQuotes(viewer, replies as FeedItem[]);
    }),
    likes: publicProcedure.input(z.object({ userId: z.string(), limit: pageSize })).query(async ({ input, ctx }) => {
      const viewer = ctx.user?.id ?? null;
      // A private person's likes are theirs alone, even of public posts.
      if (!(await isOpen(viewer, input.userId))) return [];
      const liked = await visiblePosts(viewer)
        .innerJoin('like', 'like.post_id', 'post.id')
        .where('like.liker_id', '=', input.userId)
        .orderBy(sql`"like".created_at DESC NULLS LAST`)
        .limit(input.limit)
        .execute();
      return withQuotes(viewer, liked as FeedItem[]);
    }),
    /** Who someone follows, or who follows them, newest first. */
    connections: publicProcedure
      .input(page.extend({ userId: z.string(), kind: z.enum(['followers', 'following']) }))
      .query(async ({ input: { userId, kind, limit, cursor }, ctx }) => {
        const [theirs, other] =
          kind === 'followers' ? (['followee_id', 'follower_id'] as const) : (['follower_id', 'followee_id'] as const);
        let query = db
          .selectFrom('follow')
          .innerJoin('user', 'user.id', `follow.${other}`)
          .where(`follow.${theirs}`, '=', userId)
          .where('user.onboarded', '=', true)
          .select(['user.id', 'user.username as handle', 'user.name', sql<string>`follow.created_at::text`.as('at')])
          .orderBy('follow.created_at', 'desc')
          .orderBy('user.id', 'desc')
          .limit(limit + 1);
        if (cursor) {
          query = query.where(sql<boolean>`(follow.created_at, "user".id) < (${cursor.at}::timestamptz, ${cursor.id})`);
        }
        const { shown, nextCursor } = paginate(await query.execute(), limit, (row) => row.id);

        const mine =
          ctx.user && shown.length
            ? await db
                .selectFrom('follow')
                .select('followee_id')
                .where('follower_id', '=', ctx.user.id)
                .where(
                  'followee_id',
                  'in',
                  shown.map((person) => person.id),
                )
                .execute()
            : [];
        const followed = new Set(mine.map((row) => row.followee_id));
        return { items: await withRequested(ctx.user?.id, shown, followed), nextCursor };
      }),
    /** Follows a public account straight away; asks to follow a private one. */
    setFollow: authedProcedure
      .input(z.object({ userId: z.string(), following: z.boolean() }))
      .mutation(async ({ input, ctx }) => {
        const follower_id = ctx.user.id;
        const followee_id = input.userId;
        if (follower_id === followee_id) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'You can’t follow yourself.' });
        }

        return db.transaction().execute(async (trx) => {
          // Locked, so the account can't turn public or private halfway through.
          const found = await trx
            .selectFrom('user')
            .select('private')
            .where('id', '=', followee_id)
            .where('onboarded', '=', true)
            .forShare()
            .executeTakeFirst();
          if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'That person doesn’t have a profile.' });

          if (!input.following) {
            await trx
              .deleteFrom('follow')
              .where('follower_id', '=', follower_id)
              .where('followee_id', '=', followee_id)
              .execute();
            await trx
              .deleteFrom('follow_request')
              .where('requester_id', '=', follower_id)
              .where('target_id', '=', followee_id)
              .execute();
            return 'none' as const;
          }

          const already = await trx
            .selectFrom('follow')
            .select('followee_id')
            .where('follower_id', '=', follower_id)
            .where('followee_id', '=', followee_id)
            .executeTakeFirst();
          if (already) return 'following' as const;

          if (found.private) {
            await trx
              .insertInto('follow_request')
              .values({ requester_id: follower_id, target_id: followee_id })
              .onConflict((oc) => oc.doNothing())
              .execute();
            return 'requested' as const;
          }
          await trx
            .insertInto('follow')
            .values({ follower_id, followee_id })
            .onConflict((oc) => oc.doNothing())
            .execute();
          return 'following' as const;
        });
      }),
    /** The signed-in person's own waiting requests, newest first. */
    requests: authedProcedure.input(page).query(async ({ input: { limit, cursor }, ctx }) => {
      let query = db
        .selectFrom('follow_request')
        .innerJoin('user', 'user.id', 'follow_request.requester_id')
        .where('follow_request.target_id', '=', ctx.user.id)
        .where('user.onboarded', '=', true)
        .select([
          'user.id',
          'user.username as handle',
          'user.name',
          sql<string>`follow_request.created_at::text`.as('at'),
        ])
        .orderBy('follow_request.created_at', 'desc')
        .orderBy('user.id', 'desc')
        .limit(limit + 1);
      if (cursor) {
        query = query.where(
          sql<boolean>`(follow_request.created_at, "user".id) < (${cursor.at}::timestamptz, ${cursor.id})`,
        );
      }
      const { shown, nextCursor } = paginate(await query.execute(), limit, (row) => row.id);
      return { items: shown.map(({ id, handle, name }) => ({ id, handle: handle!, name })), nextCursor };
    }),
    requestCount: authedProcedure.query(async ({ ctx }) => {
      const { n } = await db
        .selectFrom('follow_request')
        .where('target_id', '=', ctx.user.id)
        .select(db.fn.countAll().as('n'))
        .executeTakeFirstOrThrow();
      return Number(n);
    }),
    respondToRequest: authedProcedure
      .input(z.object({ userId: z.string(), accept: z.boolean() }))
      .mutation(async ({ input, ctx }) => {
        await db.transaction().execute(async (trx) => {
          const { numDeletedRows } = await trx
            .deleteFrom('follow_request')
            .where('requester_id', '=', input.userId)
            .where('target_id', '=', ctx.user.id)
            .executeTakeFirstOrThrow();
          // Nothing to approve if they withdrew it.
          if (input.accept && numDeletedRows > 0n) {
            await trx
              .insertInto('follow')
              .values({ follower_id: input.userId, followee_id: ctx.user.id })
              .onConflict((oc) => oc.doNothing())
              .execute();
          }
        });
      }),
    /** Stops someone following you, which also ends their access to a private account. */
    removeFollower: authedProcedure.input(z.object({ userId: z.string() })).mutation(async ({ input, ctx }) => {
      await db
        .deleteFrom('follow')
        .where('follower_id', '=', input.userId)
        .where('followee_id', '=', ctx.user.id)
        .execute();
    }),
  },

  account: {
    get: authedProcedure.query(async ({ ctx }) => {
      const me = await db
        .selectFrom('user')
        .select(['username', 'name', 'private'])
        .where('id', '=', ctx.user.id)
        .executeTakeFirstOrThrow();
      return { handle: me.username!, displayName: me.name, private: me.private };
    }),
    update: authedProcedure
      .input(z.object({ handle: z.string().max(200), displayName: z.string().max(200), private: z.boolean() }))
      .mutation(async ({ input, ctx }) => {
        const handle = parseHandle(input.handle);
        const displayName = parseDisplayName(input.displayName);
        if (!handle.ok || !displayName.ok) {
          return {
            ok: false as const,
            errors: {
              handle: handle.ok ? undefined : handle.error,
              displayName: displayName.ok ? undefined : displayName.error,
            },
          };
        }
        try {
          await db.transaction().execute(async (trx) => {
            await trx
              .updateTable('user')
              .set({ username: handle.value, name: displayName.value, private: input.private, updated_at: new Date() })
              .where('id', '=', ctx.user.id)
              .execute();
            // Posts keep a copy of their author's names; bring those along.
            await trx
              .updateTable('post')
              .set({ author_handle: handle.value, author_display_name: displayName.value })
              .where('author_id', '=', ctx.user.id)
              .execute();
            // A public account has nothing to approve: everyone waiting now follows.
            if (!input.private) {
              await sql`
                INSERT INTO follow (follower_id, followee_id)
                SELECT requester_id, target_id FROM follow_request WHERE target_id = ${ctx.user.id}
                ON CONFLICT DO NOTHING
              `.execute(trx);
              await trx.deleteFrom('follow_request').where('target_id', '=', ctx.user.id).execute();
            }
          });
        } catch (error) {
          if (isHandleCollision(error)) {
            return { ok: false as const, errors: { handle: HANDLE_TAKEN, displayName: undefined } };
          }
          throw error;
        }
        return { ok: true as const, handle: handle.value };
      }),
  },

  onboarding: {
    // Advisory only. `complete` is what settles who gets a handle.
    checkHandle: onboardingProcedure.input(z.string().max(200)).query(async ({ input }) => {
      const handle = parseHandle(input);
      if (!handle.ok) return { available: false, error: handle.error };

      const taken = await db.selectFrom('user').select('id').where('username', '=', handle.value).executeTakeFirst();
      return taken ? { available: false, error: HANDLE_TAKEN } : { available: true, handle: handle.value };
    }),
    complete: onboardingProcedure
      // Unknown keys are stripped, so a request can't set `onboarded` or pick another user.
      .input(z.object({ handle: z.string().max(200), displayName: z.string().max(200) }))
      .mutation(async ({ input, ctx }) => {
        const handle = parseHandle(input.handle);
        const displayName = parseDisplayName(input.displayName);
        if (!handle.ok || !displayName.ok) {
          return {
            ok: false as const,
            errors: {
              handle: handle.ok ? undefined : handle.error,
              displayName: displayName.ok ? undefined : displayName.error,
            },
          };
        }

        try {
          // A single UPDATE, so the profile and the flag are committed together or not at all.
          const { numUpdatedRows } = await db
            .updateTable('user')
            .set({ username: handle.value, name: displayName.value, onboarded: true, updated_at: new Date() })
            .where('id', '=', ctx.user.id)
            .where('onboarded', '=', false)
            .executeTakeFirstOrThrow();
          if (numUpdatedRows === 0n) throw new TRPCError({ code: 'CONFLICT', message: ALREADY_ONBOARDED });
        } catch (error) {
          if (isHandleCollision(error)) {
            return { ok: false as const, errors: { handle: HANDLE_TAKEN, displayName: undefined } };
          }
          throw error;
        }

        return { ok: true as const };
      }),
  },

  book: {
    setReadingProgress: authedProcedure
      .input(z.object({ chapterId: z.string(), paragraphIndexLastRead: z.int() }))
      .mutation(async ({ input, ctx }) => {
        const user_id = ctx.user.id;
        const { chapterId: chapter_id, paragraphIndexLastRead: paragraph_index_last_read } = input;

        await db
          .insertInto('reading_progress')
          .values({
            user_id,
            chapter_id,
            paragraph_index_last_read,
          })
          .onConflict((oc) =>
            oc.columns(['user_id', 'chapter_id']).doUpdateSet((eb) => ({
              paragraph_index_last_read: eb.ref('excluded.paragraph_index_last_read'),
              last_read_on: new Date(),
            })),
          )
          .execute();
      }),
    getAllReadingProgress: authedProcedure.query(async ({ ctx }) => {
      const userId = ctx.user.id;

      return await db.selectFrom('reading_progress').selectAll().where('user_id', '=', userId).execute();
    }),
    getMostRecentlyReadChapter: authedProcedure.query(async ({ ctx }) => {
      const userId = ctx.user.id;

      return await db
        .selectFrom('reading_progress')
        .select(['chapter_id', 'paragraph_index_last_read', 'last_read_on'])
        .where('user_id', '=', userId)
        .orderBy('last_read_on', 'desc')
        .executeTakeFirst();
    }),
  },
});
export type AppRouter = typeof appRouter;
