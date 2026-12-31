import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { DB } from '../src/db';
import { json } from '../src/util';

const db = new Kysely<DB>({
  dialect: new PostgresDialect({
    pool: new Pool({
      connectionString: process.env.DATABASE_URL,
    }),
  }),
});

async function populateDataForDebugging(db: Kysely<DB>) {
  const chloe = {
    id: 'G6hNXbQZtYTt39SRvxFvzkMeMrGpi37T',
    handle: 'mushchlo',
    display: 'Chloe M',
  };
  const billW = {
    id: 'b6qEHSoz6J3L6y6PbmSLgWl3k7Y5H8Ne',
    handle: 'simplebutnoteasy',
    display: 'Bill W',
  };

  const postOne = {
    id: '019c1ffd-4984-7fc6-8d75-553801220ffc',
    author_id: chloe.id,
    author_handle: chloe.handle,
    author_display_name: chloe.display,
    content: json([
      {
        _type: 'block',
        _key: 'c0a7e700e0ca',
        style: 'normal',
        markDefs: [],
        children: [
          {
            _type: 'span',
            _key: '5c5006ef0c7b',
            text: 'H ello',
            marks: [],
          },
        ],
      },
    ]),
  };
  const postTwo = {
    id: '019c1ffc-c072-71a6-b180-c2bb16f60c60',
    author_id: billW.id,
    author_handle: billW.handle,
    author_display_name: billW.display,
    created_at: new Date(1935, 0),
    content: json([
      {
        _type: 'block',
        _key: '102974e449be',
        children: [
          {
            _type: 'span',
            _key: 'fbb373bb8132',
            text: 'My friend suggested what then seemed a novel idea. He said,',
            marks: [],
          },
        ],
        markDefs: [],
        style: 'normal',
      },
      {
        _type: 'block',
        _key: '9d37d42b14e9',
        children: [
          {
            _type: 'span',
            _key: 'fbb373bb8132',
            text: "Why don't you choose your own conception of God?",
            marks: [],
          },
        ],
        markDefs: [],
        style: 'blockquote',
      },
    ]),
  };

  console.log('Writing debug data...');

  for (const { id, handle, display } of [chloe, billW]) {
    await db
      .insertInto('user')
      .values({ id, username: handle, name: display, email: `${handle}@example.com`, onboarded: true })
      .onConflict((oc) => oc.column('id').doNothing())
      .execute();
  }

  await db.insertInto('post').values(postOne).execute();
  await db.insertInto('post').values(postTwo).execute();

  await db.insertInto('like').values({ post_id: postOne.id, liker_id: chloe.id, created_at: new Date() }).execute();
  await db
    .insertInto('repost')
    .values({ post_id: postTwo.id, reposter_id: chloe.id, created_at: new Date() })
    .execute();

  await db.destroy();

  console.log('Debug data written.');
}

populateDataForDebugging(db).catch(async (error) => {
  console.error('Writing debug data failed. Is the database running and its schema up to date?', error);
  process.exitCode = 1;
  await db.destroy();
});
