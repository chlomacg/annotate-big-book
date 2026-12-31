import { initTRPC, TRPCError } from '@trpc/server';
import z from 'zod';
import { db } from './db';
import superjson from 'superjson';
import { type ChangeFieldIn, json, type Simplify } from './util';
import { type PortableTextBlock } from '@portabletext/editor';
import { auth } from './auth';
import { type CreateExpressContextOptions } from '@trpc/server/adapters/express';
import { fromNodeHeaders } from 'better-auth/node';
import { parseDisplayName, parseHandle } from './shared/profile';
import { verifyPost } from '../../web/src/lib/post-editor/verify';
import { QUOTE_TYPE } from '../../web/src/lib/post-editor/post';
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

/** Posts with their author's public identity. Authors who haven't onboarded are left out. */
const visiblePosts = () =>
  db
    .selectFrom('post')
    .innerJoin('user', 'user.id', 'post.author_id')
    .where('user.onboarded', '=', true)
    .select([
      'post.id',
      'post.author_id',
      'post.parent_id',
      'post.created_at',
      'post.content',
      'user.username as author_handle',
      'user.name as author_display_name',
    ])
    // Onboarded users always have a handle (database check constraint).
    .$narrowType<{ author_handle: string }>();

async function requirePost(id: string) {
  const post = await visiblePosts().where('post.id', '=', id).executeTakeFirst();
  if (!post) throw new TRPCError({ code: 'NOT_FOUND', message: NO_SUCH_POST });
}

type StoredPost = Awaited<ReturnType<ReturnType<typeof visiblePosts>['execute']>>[number];
type FeedPost = Simplify<ChangeFieldIn<StoredPost, 'content', PortableTextBlock[]>>;

async function createPost(
  author: { id: string; name: string; username: string },
  input: unknown[],
  parent_id: string | null,
) {
  // Store the rebuilt copy, never the client's: quote text comes from our own books.
  const checked = verifyPost(books, { title: '', body: input });
  if (!checked.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: checked.error });
  const { body } = checked.post;
  if (!body.some((b) => b._type === QUOTE_TYPE || b.children.some((span) => span.text.trim()))) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Your post is empty. Write something or add a quote first.' });
  }

  const stored = await db
    .insertInto('post')
    .values({
      content: json(body),
      parent_id,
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
    fetchMostRecent: publicProcedure.input(z.number()).query(async (opts) => {
      const posts = await visiblePosts()
        .where('post.parent_id', 'is', null)
        .orderBy('post.created_at', 'desc')
        .limit(opts.input)
        .execute();

      return posts as FeedPost[];
    }),
    fetchReplies: publicProcedure.input(z.uuidv7()).query(async ({ input }) => {
      const replies = await visiblePosts()
        .where('post.parent_id', '=', input)
        .orderBy('post.created_at', 'asc')
        .limit(200)
        .execute();

      return replies as FeedPost[];
    }),
    interactions: {
      getStats: publicProcedure.input(z.uuidv7()).query(async (opts) => {
        const postId = opts.input;

        const { likes } = await db
          .selectFrom('like')
          .where('post_id', '=', postId)
          .select(db.fn.countAll<number>().as('likes'))
          .executeTakeFirstOrThrow();
        const { reposts } = await db
          .selectFrom('repost')
          .where('post_id', '=', postId)
          .select(db.fn.countAll<number>().as('reposts'))
          .executeTakeFirstOrThrow();
        const { replies } = await visiblePosts()
          .clearSelect()
          .where('post.parent_id', '=', postId)
          .select(db.fn.countAll<number>().as('replies'))
          .executeTakeFirstOrThrow();

        // Postgres sends counts as strings.
        return { postId: opts.input, likes: Number(likes), reposts: Number(reposts), replies: Number(replies) };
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

        return { postId: opts.input, liked, reposted };
      }),
    },
    send: authedProcedure.input(portableTextValidator).mutation(({ input, ctx }) => createPost(ctx.user, input, null)),
    reply: authedProcedure
      .input(z.object({ parentId: z.uuidv7(), body: portableTextValidator }))
      .mutation(async ({ input, ctx }) => {
        await requirePost(input.parentId);
        return createPost(ctx.user, input.body, input.parentId);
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
        await requirePost(post_id);

        if (liked) {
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
        await requirePost(post_id);

        if (reposted) {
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
