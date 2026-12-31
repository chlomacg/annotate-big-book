import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db';
import { auth } from '../src/auth';
import { appRouter, createContext } from '../src/appRouter';

const BASE = 'http://localhost:4000/auth';

/** Runs the real Better Auth Google flow, faking only Google's token endpoint. */
async function signInWithGoogle(sub: string, name = 'Real Legalname') {
  const start = await auth.handler(
    new Request(`${BASE}/sign-in/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
      body: JSON.stringify({
        provider: 'google',
        callbackURL: 'http://localhost:5173/social',
        newUserCallbackURL: 'http://localhost:5173/onboarding',
      }),
    }),
  );
  const { url } = (await start.json()) as { url: string };
  const state = new URL(url).searchParams.get('state')!;

  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const claims = {
    sub,
    name,
    email: `${sub}@example.com`,
    email_verified: true,
    picture: 'https://example.com/me.jpg',
  };
  const idToken = `${encode({ alg: 'RS256' })}.${encode(claims)}.signature`;
  vi.stubGlobal('fetch', async () => Response.json({ access_token: 'x', id_token: idToken, token_type: 'Bearer' }));

  const callback = await auth.handler(
    new Request(`${BASE}/callback/google?code=abc&state=${state}`, {
      headers: { cookie: cookieHeader(start) },
    }),
  );
  vi.unstubAllGlobals();

  const cookie = cookieHeader(callback);
  return { cookie, redirect: callback.headers.get('location') };
}

const cookieHeader = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');

/** A tRPC caller that authenticates exactly as an HTTP request would. */
async function callerFor(cookie = '') {
  const context = await createContext({ req: { headers: { cookie } } } as never);
  return appRouter.createCaller(context);
}

const userByEmail = (sub: string) =>
  db.selectFrom('user').selectAll().where('email', '=', `${sub}@example.com`).executeTakeFirstOrThrow();

const paragraph = [
  { _type: 'block', _key: 'a', style: 'normal', children: [{ _type: 'span', _key: 'b', text: 'hi' }] },
];

beforeEach(async () => {
  await sql`TRUNCATE "user", post, "like", repost, reading_progress, session, account, verification CASCADE`.execute(
    db,
  );
});
afterAll(() => db.destroy());

describe('Google sign-in', () => {
  it('creates an incomplete user without storing the Google photo', async () => {
    const { redirect } = await signInWithGoogle('one');
    expect(redirect).toBe('http://localhost:5173/onboarding');
    expect(await userByEmail('one')).toMatchObject({ onboarded: false, username: null, image: null });
  });

  it('reuses an incomplete account on the next sign-in', async () => {
    await signInWithGoogle('one');
    const { cookie } = await signInWithGoogle('one');
    await expect((await callerFor(cookie)).post.fetchMostRecent(10)).rejects.toThrow('Finish setting up your profile');
    expect(await db.selectFrom('user').selectAll().execute()).toHaveLength(1);
    expect(await db.selectFrom('account').selectAll().execute()).toHaveLength(1);
  });

  it('keeps the chosen identity when an onboarded user returns', async () => {
    const first = await signInWithGoogle('one');
    await (await callerFor(first.cookie)).onboarding.complete({ handle: 'pseud', displayName: 'Pseud O' });

    const again = await signInWithGoogle('one');
    expect(again.redirect).toBe('http://localhost:5173/social');
    expect(await userByEmail('one')).toMatchObject({ name: 'Pseud O', username: 'pseud', image: null });
    await expect((await callerFor(again.cookie)).post.fetchMostRecent(10)).resolves.toEqual([]);
  });
});

describe('access before onboarding', () => {
  it('blocks every app procedure', async () => {
    const caller = await callerFor((await signInWithGoogle('one')).cookie);
    const id = '019c1ffd-4984-7fc6-8d75-553801220ffc';
    const calls = [
      () => caller.post.fetchMostRecent(10),
      () => caller.post.send(paragraph),
      () => caller.post.reply({ parentId: id, body: paragraph }),
      () => caller.post.fetchReplies(id),
      () => caller.post.interactions.getStats(id),
      () => caller.post.interactions.byUser(id),
      () => caller.post.setLikeOnPost({ postId: id, likeState: true }),
      () => caller.post.setRepost({ postId: id, repostState: true }),
      () => caller.user.getUser('anything'),
      () => caller.book.setReadingProgress({ chapterId: 'c', paragraphIndexLastRead: 1 }),
      () => caller.book.getAllReadingProgress(),
      () => caller.book.getMostRecentlyReadChapter(),
    ];
    for (const call of calls) await expect(call()).rejects.toThrow('Finish setting up your profile');
  });

  it('rejects onboarding from signed-out visitors', async () => {
    const caller = await callerFor();
    await expect(caller.onboarding.complete({ handle: 'pseud', displayName: 'P' })).rejects.toThrow('not signed in');
  });

  it('has no generic profile update endpoint', async () => {
    const { cookie } = await signInWithGoogle('one');
    const response = await auth.handler(
      new Request(`${BASE}/update-user`, {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json', origin: 'http://localhost:5173' },
        body: JSON.stringify({ name: 'changed', onboarded: true }),
      }),
    );
    expect(response.status).toBe(404);
    expect(await userByEmail('one')).toMatchObject({ name: 'Real Legalname', onboarded: false });
  });
});

describe('completing onboarding', () => {
  it('saves the normalized handle and chosen name', async () => {
    const { cookie } = await signInWithGoogle('one');
    const result = await (await callerFor(cookie)).onboarding.complete({ handle: ' PseuD ', displayName: ' Pseud O ' });
    expect(result).toEqual({ ok: true });
    expect(await userByEmail('one')).toMatchObject({ username: 'pseud', name: 'Pseud O', onboarded: true });
  });

  it('writes nothing when a field is invalid', async () => {
    const { cookie } = await signInWithGoogle('one');
    const result = await (await callerFor(cookie)).onboarding.complete({ handle: 'pseud', displayName: '  ' });
    expect(result.ok).toBe(false);
    expect(await userByEmail('one')).toMatchObject({ username: null, name: 'Real Legalname', onboarded: false });
  });

  it('ignores extra fields, including another user id', async () => {
    const { cookie } = await signInWithGoogle('one');
    await signInWithGoogle('two');
    const other = await userByEmail('two');
    const input = { handle: 'pseud', displayName: 'P', id: other.id, userId: other.id, onboarded: false };
    await (await callerFor(cookie)).onboarding.complete(input);
    expect(await userByEmail('one')).toMatchObject({ onboarded: true });
    expect(await userByEmail('two')).toMatchObject({ onboarded: false, username: null });
  });

  it('cannot be repeated to change the profile', async () => {
    const { cookie } = await signInWithGoogle('one');
    await (await callerFor(cookie)).onboarding.complete({ handle: 'pseud', displayName: 'P' });
    const caller = await callerFor(cookie);
    await expect(caller.onboarding.complete({ handle: 'other', displayName: 'Q' })).rejects.toThrow('already set up');
  });

  it('rejects a taken handle regardless of case', async () => {
    const one = await callerFor((await signInWithGoogle('one')).cookie);
    const two = await callerFor((await signInWithGoogle('two')).cookie);
    await one.onboarding.complete({ handle: 'pseud', displayName: 'One' });
    expect(await two.onboarding.checkHandle('PSEUD')).toMatchObject({ available: false });
    expect(await two.onboarding.complete({ handle: 'PSEUD', displayName: 'Two' })).toMatchObject({
      ok: false,
      errors: { handle: 'That handle is taken.' },
    });
    expect(await userByEmail('two')).toMatchObject({ onboarded: false, username: null });
  });

  it('gives a contested handle to exactly one user', async () => {
    const callers = [];
    for (const sub of ['a', 'b', 'c', 'd']) callers.push(await callerFor((await signInWithGoogle(sub)).cookie));
    const results = await Promise.all(
      callers.map((caller) => caller.onboarding.complete({ handle: 'wanted', displayName: 'W' })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const winners = await db.selectFrom('user').selectAll().where('onboarded', '=', true).execute();
    expect(winners).toHaveLength(1);
  });

  it('cannot be marked onboarded without a profile, even directly in the database', async () => {
    await signInWithGoogle('one');
    await expect(db.updateTable('user').set({ onboarded: true }).execute()).rejects.toThrow('user_onboarded_profile');
  });
});

describe('public data', () => {
  it('shows the chosen identity and no private Google details', async () => {
    const { cookie } = await signInWithGoogle('one');
    await (await callerFor(cookie)).onboarding.complete({ handle: 'pseud', displayName: 'Pseud O' });
    await (await callerFor(cookie)).post.send(paragraph);

    const visitor = await callerFor();
    const [post] = await visitor.post.fetchMostRecent(10);
    expect(post).toMatchObject({ author_handle: 'pseud', author_display_name: 'Pseud O' });

    const user = await userByEmail('one');
    const publicData = JSON.stringify([post, await visitor.user.getUser(user.id)]);
    expect(publicData).not.toContain('example.com');
    expect(publicData).not.toContain('Legalname');
  });

  it('hides posts and profiles of users who have not onboarded', async () => {
    await signInWithGoogle('one');
    const { id } = await userByEmail('one');
    await db
      .insertInto('post')
      .values({ author_id: id, author_handle: '', author_display_name: '', content: sql`'[]'::jsonb` })
      .execute();
    const visitor = await callerFor();
    expect(await visitor.post.fetchMostRecent(10)).toEqual([]);
    expect(await visitor.user.getUser(id)).toBeUndefined();
  });
});

describe('post checking', () => {
  const quote = { _type: 'bookQuote', _key: 'q', bookId: 'big-book', chapterId: 'preface', ranges: '0-3' };

  async function onboardedCaller() {
    const { cookie } = await signInWithGoogle('one');
    await (await callerFor(cookie)).onboarding.complete({ handle: 'pseud', displayName: 'P' });
    return callerFor(cookie);
  }

  it('fills in quote text from the server copy of the book', async () => {
    const caller = await onboardedCaller();
    await caller.post.send([{ ...quote, text: 'made up', citation: 'made up', extra: 1 }]);
    const [post] = await caller.post.fetchMostRecent(1);
    expect(post.content[0]).toMatchObject({ text: expect.stringMatching(/^This is the/), ranges: '0-3' });
    expect(JSON.stringify(post.content)).not.toMatch(/made up|extra/);
  });

  it.each([
    ['an unknown block type', [{ _type: 'image', _key: 'a' }]],
    ['a link annotation', [{ ...paragraph[0], markDefs: [{ _type: 'link', _key: 'l' }] }]],
    ['a made-up chapter', [{ ...quote, chapterId: 'nope' }]],
    ['ranges outside the chapter', [{ ...quote, ranges: '0-999999' }]],
    ['an empty post', [{ ...paragraph[0], children: [{ _type: 'span', _key: 'b', text: '  ' }] }]],
  ])('rejects %s', async (_, body) => {
    const caller = await onboardedCaller();
    await expect(caller.post.send(body)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(await db.selectFrom('post').selectAll().execute()).toHaveLength(0);
  });
});

describe('replies and reactions', () => {
  async function setup() {
    const { cookie } = await signInWithGoogle('one');
    await (await callerFor(cookie)).onboarding.complete({ handle: 'pseud', displayName: 'P' });
    const caller = await callerFor(cookie);
    const id = (await caller.post.send(paragraph))!;
    return { caller, id };
  }

  it('keeps replies off the timeline and under their parent', async () => {
    const { caller, id } = await setup();
    const replyId = (await caller.post.reply({ parentId: id, body: [{ ...paragraph[0], indent: 2 }] }))!;
    await caller.post.reply({ parentId: replyId, body: paragraph });

    expect((await caller.post.fetchMostRecent(10)).map((p) => p.id)).toEqual([id]);
    const replies = await caller.post.fetchReplies(id);
    expect(replies).toMatchObject([{ id: replyId, parent_id: id, content: [{ indent: 2 }] }]);
    expect(await caller.post.interactions.getStats(id)).toMatchObject({ replies: 1 });
  });

  it('checks replies like posts', async () => {
    const { caller, id } = await setup();
    const missing = '019c1ffd-4984-7fc6-8d75-553801220ffc';
    await expect(caller.post.reply({ parentId: missing, body: paragraph })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(caller.post.reply({ parentId: id, body: [{ ...paragraph[0], indent: 99 }] })).rejects.toThrow(
      'indent',
    );
  });

  it('likes and reposts once however often asked, and can undo', async () => {
    const { caller, id } = await setup();
    for (let i = 0; i < 2; i++) {
      await caller.post.setLikeOnPost({ postId: id, likeState: true });
      await caller.post.setRepost({ postId: id, repostState: true });
    }
    expect(await caller.post.interactions.getStats(id)).toMatchObject({ likes: 1, reposts: 1 });
    expect(await caller.post.interactions.byUser(id)).toMatchObject({ liked: true, reposted: true });
    await caller.post.setLikeOnPost({ postId: id, likeState: false });
    await caller.post.setRepost({ postId: id, repostState: false });
    expect(await caller.post.interactions.byUser(id)).toMatchObject({ liked: false, reposted: false });
  });
});
