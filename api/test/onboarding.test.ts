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
  await sql`TRUNCATE "user", post, "like", repost, reading_progress, follow, follow_request, bookmark, session, account, verification CASCADE`.execute(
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
    await expect((await callerFor(cookie)).post.explore(10)).rejects.toThrow('Finish setting up your profile');
    expect(await db.selectFrom('user').selectAll().execute()).toHaveLength(1);
    expect(await db.selectFrom('account').selectAll().execute()).toHaveLength(1);
  });

  it('keeps the chosen identity when an onboarded user returns', async () => {
    const first = await signInWithGoogle('one');
    await (await callerFor(first.cookie)).onboarding.complete({ handle: 'pseud', displayName: 'Pseud O' });

    const again = await signInWithGoogle('one');
    expect(again.redirect).toBe('http://localhost:5173/social');
    expect(await userByEmail('one')).toMatchObject({ name: 'Pseud O', username: 'pseud', image: null });
    await expect((await callerFor(again.cookie)).post.explore(10)).resolves.toEqual([]);
  });
});

describe('access before onboarding', () => {
  it('blocks every app procedure', async () => {
    const caller = await callerFor((await signInWithGoogle('one')).cookie);
    const id = '019c1ffd-4984-7fc6-8d75-553801220ffc';
    const calls = [
      () => caller.post.explore(10),
      () => caller.post.send(paragraph),
      () => caller.post.reply({ parentId: id, body: paragraph }),
      () => caller.post.edit({ postId: id, body: paragraph }),
      () => caller.post.delete(id),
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
    const [post] = await visitor.post.explore(10);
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
    expect(await visitor.post.explore(10)).toEqual([]);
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
    const [post] = await caller.post.explore(1);
    expect(post.content[0]).toMatchObject({ text: expect.stringMatching(/^This is the/), ranges: '0-3' });
    expect(JSON.stringify(post.content)).not.toMatch(/made up|extra/);
  });

  it('keeps links and custom quotes, without extra fields', async () => {
    const caller = await onboardedCaller();
    await caller.post.send([
      {
        ...paragraph[0],
        markDefs: [{ _type: 'link', _key: 'l', href: 'https://example.com/a', onclick: 'extra' }],
        children: [{ _type: 'span', _key: 'b', text: 'hi', marks: ['strong', 'l'] }],
      },
      { _type: 'customQuote', _key: 'c', text: ' Easy does it ', source: 'A friend', extra: 1 },
    ]);
    const [post] = await caller.post.explore(1);
    expect(post.content).toMatchObject([
      { markDefs: [{ _type: 'link', _key: 'l', href: 'https://example.com/a' }], children: [{ marks: ['strong', 'l'] }] },
      { _type: 'customQuote', text: 'Easy does it', source: 'A friend' },
    ]);
    expect(JSON.stringify(post.content)).not.toMatch(/extra/);
  });

  it.each([
    ['an unknown block type', [{ _type: 'image', _key: 'a' }]],
    ['a link with no address', [{ ...paragraph[0], markDefs: [{ _type: 'link', _key: 'l' }] }]],
    ['a script link', [{ ...paragraph[0], markDefs: [{ _type: 'link', _key: 'l', href: 'javascript:alert(1)' }] }]],
    ['an empty custom quote', [{ _type: 'customQuote', _key: 'c', text: ' ' }]],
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

    expect((await caller.post.explore(10)).map((p) => p.id)).toEqual([id]);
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

describe('following, timeline and profiles', () => {
  async function member(sub: string) {
    const { cookie } = await signInWithGoogle(sub);
    await (await callerFor(cookie)).onboarding.complete({ handle: sub, displayName: sub.toUpperCase() });
    const { id } = await userByEmail(sub);
    return { id, caller: await callerFor(cookie) };
  }
  const ids = (posts: { id: string }[]) => posts.map((p) => p.id);

  it('shows the timeline only from yourself and people you follow, newest activity first', async () => {
    const [ann, bob, cat] = [await member('ann'), await member('bob'), await member('cat')];
    const fromCat = await cat.caller.post.send(paragraph);
    const fromBob = await bob.caller.post.send(paragraph);
    const fromAnn = await ann.caller.post.send(paragraph);

    expect(ids((await ann.caller.post.timeline({ limit: 10 })).items)).toEqual([fromAnn]);
    await ann.caller.user.setFollow({ userId: bob.id, following: true });
    expect(ids((await ann.caller.post.timeline({ limit: 10 })).items)).toEqual([fromAnn, fromBob]);

    // Bob reposting Cat's older post brings it to the top, labelled, and only once.
    await bob.caller.post.setRepost({ postId: fromCat, repostState: true });
    const timeline = (await ann.caller.post.timeline({ limit: 10 })).items;
    expect(ids(timeline)).toEqual([fromCat, fromAnn, fromBob]);
    expect(timeline[0].reposted_by).toEqual({ handle: 'bob', name: 'BOB' });

    await ann.caller.user.setFollow({ userId: bob.id, following: false });
    expect(ids((await ann.caller.post.timeline({ limit: 10 })).items)).toEqual([fromAnn]);
    await expect((await callerFor()).post.timeline({ limit: 10 })).rejects.toThrow('not signed in');
  });

  it('counts follows once and refuses following yourself or a stranger', async () => {
    const [ann, bob] = [await member('ann'), await member('bob')];
    await ann.caller.user.setFollow({ userId: bob.id, following: true });
    await ann.caller.user.setFollow({ userId: bob.id, following: true });
    expect(await ann.caller.user.profile('BOB')).toMatchObject({ followers: 1, following: 0, followedByMe: true });
    expect(await (await callerFor()).user.profile('ann')).toMatchObject({ following: 1, followedByMe: false });
    expect(await ann.caller.user.profile('nobody')).toBeNull();
    expect(JSON.stringify(await ann.caller.user.profile('bob'))).not.toContain('@example.com');
    await expect(ann.caller.user.setFollow({ userId: ann.id, following: true })).rejects.toThrow('yourself');
    await expect(ann.caller.user.setFollow({ userId: 'nope', following: true })).rejects.toThrow('profile');
  });

  it('splits a profile into posts and reposts, replies, and likes', async () => {
    const [ann, bob] = [await member('ann'), await member('bob')];
    const fromBob = await bob.caller.post.send(paragraph);
    const fromAnn = await ann.caller.post.send(paragraph);
    const reply = await ann.caller.post.reply({ parentId: fromBob, body: paragraph });
    await ann.caller.post.setRepost({ postId: fromBob, repostState: true });
    await ann.caller.post.setLikeOnPost({ postId: fromBob, likeState: true });

    const visitor = await callerFor();
    const input = { userId: ann.id, limit: 10 };
    expect(ids(await visitor.user.posts(input))).toEqual([fromBob, fromAnn]);
    const [answer] = await visitor.user.replies(input);
    expect(answer).toMatchObject({ id: reply, reply_to_handle: 'bob' });
    expect(ids(await visitor.user.likes(input))).toEqual([fromBob]);
    expect(await visitor.user.likes({ userId: bob.id, limit: 10 })).toEqual([]);
  });

  it('ranks explore by other people’s engagement, not the author’s own', async () => {
    const [ann, bob] = [await member('ann'), await member('bob')];
    const liked = await ann.caller.post.send(paragraph);
    const selfPromoted = await ann.caller.post.send(paragraph);
    await ann.caller.post.setLikeOnPost({ postId: selfPromoted, likeState: true });
    await ann.caller.post.reply({ parentId: selfPromoted, body: paragraph });
    const newest = await ann.caller.post.send(paragraph);
    await bob.caller.post.setLikeOnPost({ postId: liked, likeState: true });

    expect(ids(await bob.caller.post.explore(10))).toEqual([liked, newest, selfPromoted]);
  });

  it('hides a private account’s posts, likes and reposts from everyone else, by every route', async () => {
    const [ann, bob] = [await member('ann'), await member('bob')];
    const fromBob = await bob.caller.post.send(paragraph);
    const secret = await ann.caller.post.send(paragraph);
    const reply = await ann.caller.post.reply({ parentId: fromBob, body: paragraph });
    const quoting = await bob.caller.post.quote({ postId: secret, body: paragraph });
    const answer = await bob.caller.post.reply({ parentId: secret, body: paragraph });
    await ann.caller.post.setLikeOnPost({ postId: fromBob, likeState: true });
    await ann.caller.post.setRepost({ postId: fromBob, repostState: true });
    await bob.caller.post.setLikeOnPost({ postId: secret, likeState: true });
    await bob.caller.post.setBookmark({ postId: secret, bookmarked: true, note: 'mine' });

    await ann.caller.account.update({ handle: 'ann', displayName: 'ANN', private: true });

    for (const other of [bob.caller, await callerFor()]) {
      const input = { userId: ann.id, limit: 50 };
      expect(await other.user.posts(input)).toEqual([]);
      expect(await other.user.replies(input)).toEqual([]);
      expect(await other.user.likes(input)).toEqual([]);
      expect(await other.user.profile('ann')).toMatchObject({ private: true });
      await expect(other.post.fetchReplies(secret)).rejects.toThrow('doesn’t exist');
      await expect(other.post.interactions.getStats(secret)).rejects.toThrow('doesn’t exist');
      expect(await other.post.interactions.getStats(fromBob)).toMatchObject({ likes: 0, reposts: 0, replies: 0 });
      expect(ids(await other.post.fetchReplies(fromBob))).not.toContain(reply);

      const explore = await other.post.explore(50);
      expect(ids(explore).sort()).toEqual([fromBob, quoting].sort());
      expect(explore.find((p) => p.id === quoting)!.quoted).toBeNull();
      const [bobsReply] = await other.user.replies({ userId: bob.id, limit: 10 });
      expect(bobsReply).toMatchObject({ id: answer, reply_to_handle: null });
    }
    expect(ids((await bob.caller.post.timeline({ limit: 50 })).items).sort()).toEqual([fromBob, quoting].sort());
    expect((await bob.caller.post.bookmarks({ limit: 10 })).items).toEqual([]);
    await expect(bob.caller.post.setLikeOnPost({ postId: secret, likeState: true })).rejects.toThrow('doesn’t exist');
    await expect(bob.caller.post.reply({ parentId: secret, body: paragraph })).rejects.toThrow('doesn’t exist');
    await expect(bob.caller.post.quote({ postId: secret, body: paragraph })).rejects.toThrow('doesn’t exist');

    // Still all there for Ann.
    expect(ids(await ann.caller.user.posts({ userId: ann.id, limit: 10 }))).toEqual([fromBob, secret]);
    expect(await ann.caller.post.interactions.getStats(fromBob)).toMatchObject({ likes: 1, reposts: 1, replies: 1 });
  });

  it('keeps bookmarks and their notes to their owner', async () => {
    const [ann, bob] = [await member('ann'), await member('bob')];
    const postId = await bob.caller.post.send(paragraph);
    await ann.caller.post.setBookmark({ postId, bookmarked: true, note: '  read later  ' });
    await ann.caller.post.setBookmark({ postId, bookmarked: true });
    expect((await ann.caller.post.bookmarks({ limit: 10 })).items).toMatchObject([{ id: postId, note: 'read later' }]);
    expect((await bob.caller.post.bookmarks({ limit: 10 })).items).toEqual([]);
    expect(await bob.caller.post.interactions.byUser(postId)).toMatchObject({ bookmarked: false, note: '' });
    await expect((await callerFor()).post.bookmarks({ limit: 10 })).rejects.toThrow('not signed in');
    await ann.caller.post.setBookmark({ postId, bookmarked: false });
    expect((await ann.caller.post.bookmarks({ limit: 10 })).items).toEqual([]);
  });

  it('pages the timeline and follow lists without repeats or gaps', async () => {
    const [ann, bob, cat] = [await member('ann'), await member('bob'), await member('cat')];
    const sent: string[] = [];
    for (let i = 0; i < 7; i++) sent.push(await ann.caller.post.send(paragraph));
    // A repost moves a post to the top; it must not come round again further down.
    await ann.caller.post.setRepost({ postId: sent[0], repostState: true });

    const seen: string[] = [];
    let cursor = null;
    do {
      const result: Awaited<ReturnType<typeof ann.caller.post.timeline>> = await ann.caller.post.timeline({
        limit: 3,
        cursor,
      });
      seen.push(...ids(result.items));
      cursor = result.nextCursor;
    } while (cursor);
    expect(seen).toEqual([sent[0], ...sent.slice(1).reverse()]);

    await bob.caller.user.setFollow({ userId: ann.id, following: true });
    await cat.caller.user.setFollow({ userId: ann.id, following: true });
    const first = await bob.caller.user.connections({ userId: ann.id, kind: 'followers', limit: 1 });
    const second = await bob.caller.user.connections({
      userId: ann.id,
      kind: 'followers',
      limit: 1,
      cursor: first.nextCursor,
    });
    expect([...first.items, ...second.items].map((p) => p.handle)).toEqual(['cat', 'bob']);
    expect(second.nextCursor).toBeNull();
    const following = await ann.caller.user.connections({ userId: bob.id, kind: 'following', limit: 10 });
    expect(following.items).toMatchObject([{ handle: 'ann', followedByMe: false }]);
    expect(JSON.stringify(following)).not.toContain('@example.com');
  });

  it('lets only the author edit a post, and marks it edited once it changes', async () => {
    const [ann, bob] = [await member('ann'), await member('bob')];
    const postId = await ann.caller.post.send(paragraph);
    const body = [{ ...paragraph[0], children: [{ _type: 'span', _key: 'b', text: 'changed' }] }];

    await expect(bob.caller.post.edit({ postId, body })).rejects.toThrow('isn’t yours');
    await expect(ann.caller.post.edit({ postId, body: [] })).rejects.toThrow('empty');
    await ann.caller.post.edit({ postId, body: paragraph });
    expect(await bob.caller.post.explore(10)).toMatchObject([{ id: postId, edited_at: null }]);

    await ann.caller.post.edit({ postId, body });
    const [post] = await bob.caller.post.explore(10);
    expect(post).toMatchObject({ edited_at: expect.any(Date), content: [{ children: [{ text: 'changed' }] }] });
  });

  it('lets only the author delete a post, and keeps other people’s replies and quotes', async () => {
    const [ann, bob] = [await member('ann'), await member('bob')];
    const postId = await ann.caller.post.send(paragraph);
    const reply = await bob.caller.post.reply({ parentId: postId, body: paragraph });
    const quote = await bob.caller.post.quote({ postId, body: paragraph });
    await bob.caller.post.setLikeOnPost({ postId, likeState: true });
    await bob.caller.post.setRepost({ postId, repostState: true });
    await bob.caller.post.setBookmark({ postId, bookmarked: true });

    await expect(bob.caller.post.delete(postId)).rejects.toThrow('isn’t yours');
    await ann.caller.post.delete(postId);

    expect(await bob.caller.post.explore(10)).toMatchObject([{ id: quote, quoted: null }]);
    expect(await ann.caller.user.posts({ userId: ann.id, limit: 10 })).toEqual([]);
    expect(await bob.caller.user.replies({ userId: bob.id, limit: 10 })).toMatchObject([
      { id: reply, reply_to_handle: null },
    ]);
    expect((await bob.caller.post.bookmarks({ limit: 10 })).items).toEqual([]);
    await expect(bob.caller.post.fetchReplies(postId)).rejects.toThrow('doesn’t exist');
    await expect(ann.caller.post.edit({ postId, body: paragraph })).rejects.toThrow('isn’t yours');
    await expect(ann.caller.post.delete(postId)).rejects.toThrow('isn’t yours');
    const row = await db.selectFrom('post').select('content').where('id', '=', postId).executeTakeFirstOrThrow();
    expect(row.content).toEqual([]);
    expect(await db.selectFrom('like').selectAll().execute()).toEqual([]);
    expect(await db.selectFrom('repost').selectAll().execute()).toEqual([]);

    await bob.caller.post.delete(reply);
    expect(await bob.caller.user.replies({ userId: bob.id, limit: 10 })).toEqual([]);
  });

  it('changes the handle and display name, and refuses a taken handle', async () => {
    const [ann] = [await member('ann'), await member('bob')];
    const postId = await ann.caller.post.send(paragraph);
    expect(await ann.caller.account.update({ handle: 'BOB', displayName: 'A', private: false })).toMatchObject({
      ok: false,
      errors: { handle: 'That handle is taken.' },
    });
    expect(await ann.caller.account.update({ handle: 'annie', displayName: ' ', private: false })).toMatchObject({
      ok: false,
    });
    await ann.caller.account.update({ handle: 'Annie', displayName: 'Annie B', private: false });
    expect(await ann.caller.account.get()).toEqual({ handle: 'annie', displayName: 'Annie B', private: false });
    const [post] = await ann.caller.post.explore(10);
    expect(post).toMatchObject({ id: postId, author_handle: 'annie', author_display_name: 'Annie B' });
  });

  it('lets approved followers, and only them, see a private account', async () => {
    const [ann, bob, cat] = [await member('ann'), await member('bob'), await member('cat')];
    await ann.caller.account.update({ handle: 'ann', displayName: 'ANN', private: true });
    const secret = await ann.caller.post.send(paragraph);
    const input = { userId: ann.id, limit: 10 };

    expect(await bob.caller.user.setFollow({ userId: ann.id, following: true })).toBe('requested');
    expect(await bob.caller.user.profile('ann')).toMatchObject({
      requestedByMe: true,
      canSee: false,
      followers: 0,
      pendingRequests: 0,
    });
    expect(await bob.caller.user.posts(input)).toEqual([]);
    expect(await ann.caller.user.requestCount()).toBe(1);
    expect((await ann.caller.user.requests({ limit: 10 })).items).toMatchObject([{ handle: 'bob' }]);
    // Only the person asked can answer.
    await cat.caller.user.respondToRequest({ userId: bob.id, accept: true });
    expect(await bob.caller.user.posts(input)).toEqual([]);

    await ann.caller.user.respondToRequest({ userId: bob.id, accept: true });
    expect(ids(await bob.caller.user.posts(input))).toEqual([secret]);
    expect(ids((await bob.caller.post.timeline({ limit: 10 })).items)).toEqual([secret]);
    expect(await bob.caller.user.profile('ann')).toMatchObject({ canSee: true, followedByMe: true });
    await bob.caller.post.setLikeOnPost({ postId: secret, likeState: true });
    expect(await cat.caller.user.posts(input)).toEqual([]);
    await expect(cat.caller.post.fetchReplies(secret)).rejects.toThrow('doesn’t exist');

    await ann.caller.user.removeFollower({ userId: bob.id });
    expect(await bob.caller.user.posts(input)).toEqual([]);
    expect((await bob.caller.post.timeline({ limit: 10 })).items).toEqual([]);

    // Declined, withdrawn, and then approved by going public.
    await bob.caller.user.setFollow({ userId: ann.id, following: true });
    await ann.caller.user.respondToRequest({ userId: bob.id, accept: false });
    expect(await ann.caller.user.requestCount()).toBe(0);
    await bob.caller.user.setFollow({ userId: ann.id, following: true });
    await bob.caller.user.setFollow({ userId: ann.id, following: false });
    await ann.caller.user.respondToRequest({ userId: bob.id, accept: true });
    expect(await ann.caller.user.profile('ann')).toMatchObject({ followers: 0, pendingRequests: 0 });
    await cat.caller.user.setFollow({ userId: ann.id, following: true });
    await ann.caller.account.update({ handle: 'ann', displayName: 'ANN', private: false });
    expect(await cat.caller.user.profile('ann')).toMatchObject({ followedByMe: true, requestedByMe: false });
  });
});
