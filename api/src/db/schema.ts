import {
  pgTable,
  uuid,
  varchar,
  jsonb,
  timestamp,
  integer,
  index,
  foreignKey,
  unique,
  text,
  boolean,
  primaryKey,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const readingProgress = pgTable(
  'reading_progress',
  {
    userId: text('user_id').notNull(),
    chapterId: varchar('chapter_id', { length: 64 }).notNull(),
    paragraphIndexLastRead: integer('paragraph_index_last_read').notNull(),
    lastReadOn: timestamp('last_read_on', { mode: 'date' }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: 'reading_progress_userid_fkey',
    }),
    primaryKey({ columns: [table.userId, table.chapterId], name: 'reading_progress_pkey' }),
  ],
);

export const draft = pgTable('draft', {
  authorId: uuid('author_id').primaryKey().notNull(),
  authorHandle: varchar('author_handle', { length: 24 }).notNull(),
  content: jsonb().notNull(),
  timeMostRecentlyEdited: timestamp('time_most_recently_edited', { withTimezone: true, mode: 'date' })
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull(),
});

export const kyselyMigration = pgTable('kysely_migration', {
  name: varchar({ length: 255 }).primaryKey().notNull(),
  timestamp: varchar({ length: 255 }).notNull(),
});

export const kyselyMigrationLock = pgTable('kysely_migration_lock', {
  id: varchar({ length: 255 }).primaryKey().notNull(),
  isLocked: integer('is_locked').default(0).notNull(),
});

export const post = pgTable(
  'post',
  {
    id: uuid()
      .default(sql`uuidv7()`)
      .primaryKey()
      .notNull(),
    authorId: text('author_id').notNull(),
    authorHandle: varchar('author_handle', { length: 24 }).notNull(),
    authorDisplayName: varchar('author_display_name', { length: 40 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    content: jsonb().notNull(),
    // Set on replies; null for posts on the main timeline.
    parentId: uuid('parent_id'),
    // Set on posts that quote another post.
    quotedPostId: uuid('quoted_post_id'),
    editedAt: timestamp('edited_at', { withTimezone: true, mode: 'date' }),
    // A deleted post keeps an emptied row, so other people's replies and quote posts stay intact.
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    foreignKey({
      columns: [table.authorId],
      foreignColumns: [user.id],
      name: 'post_userid_fkey',
    }),
    foreignKey({
      columns: [table.parentId],
      foreignColumns: [table.id],
      name: 'post_parent_id_fkey',
    }),
    foreignKey({
      columns: [table.quotedPostId],
      foreignColumns: [table.id],
      name: 'post_quoted_post_id_fkey',
    }),
    index('post_parent_id_idx').using('btree', table.parentId),
    index('post_author_id_idx').using('btree', table.authorId, table.createdAt),
  ],
);

export const session = pgTable(
  'session',
  {
    id: text().primaryKey().notNull(),
    expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),
    token: text().notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id').notNull(),
  },
  (table) => [
    index('session_userId_idx').using('btree', table.userId.asc().nullsLast().op('text_ops')),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: 'session_user_id_user_id_fk',
    }).onDelete('cascade'),
    unique('session_token_unique').on(table.token),
  ],
);

export const user = pgTable(
  'user',
  {
    id: text().primaryKey().notNull(),
    name: text().notNull(),
    email: text().notNull(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    image: text(),
    // Null only between Google sign-in and onboarding.
    username: varchar({ length: 24 }),
    onboarded: boolean().default(false).notNull(),
    // A private account's posts, likes and reposts are returned only to its owner and approved followers.
    private: boolean().default(false).notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().notNull(),
  },
  (table) => [
    unique('user_email_unique').on(table.email),
    unique('user_username_unique').on(table.username),
    check('user_username_format', sql`${table.username} ~ '^[a-z0-9_]{3,24}$'`),
    check(
      'user_onboarded_profile',
      sql`NOT ${table.onboarded} OR (${table.username} IS NOT NULL AND char_length(btrim(${table.name})) BETWEEN 1 AND 40)`,
    ),
  ],
);

export const verification = pgTable(
  'verification',
  {
    id: text().primaryKey().notNull(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp('expires_at', { mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow().notNull(),
  },
  (table) => [index('verification_identifier_idx').using('btree', table.identifier.asc().nullsLast().op('text_ops'))],
);

export const account = pgTable(
  'account',
  {
    id: text().primaryKey().notNull(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { mode: 'date' }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { mode: 'date' }),
    scope: text(),
    password: text(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).notNull(),
  },
  (table) => [
    index('account_userId_idx').using('btree', table.userId.asc().nullsLast().op('text_ops')),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: 'account_user_id_user_id_fk',
    }).onDelete('cascade'),
  ],
);

export const like = pgTable(
  'like',
  {
    postId: uuid('post_id').notNull(),
    likerId: text('liker_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    foreignKey({
      columns: [table.postId],
      foreignColumns: [post.id],
      name: 'like_post_id_fkey',
    }),
    foreignKey({
      columns: [table.likerId],
      foreignColumns: [user.id],
      name: 'like_user_id_fkey',
    }),
    primaryKey({ columns: [table.postId, table.likerId], name: 'like_pkey' }),
    index('like_liker_id_idx').using('btree', table.likerId, table.createdAt),
  ],
);

export const repost = pgTable(
  'repost',
  {
    postId: uuid('post_id').notNull(),
    reposterId: text('reposter_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.postId],
      foreignColumns: [post.id],
      name: 'repost_post_id_fkey',
    }),
    foreignKey({
      columns: [table.reposterId],
      foreignColumns: [user.id],
      name: 'repost_user_id_fkey',
    }),
    primaryKey({ columns: [table.reposterId, table.postId], name: 'repost_pkey' }),
    index('repost_post_id_idx').using('btree', table.postId),
  ],
);

export const follow = pgTable(
  'follow',
  {
    followerId: text('follower_id').notNull(),
    followeeId: text('followee_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.followerId],
      foreignColumns: [user.id],
      name: 'follow_follower_id_fkey',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.followeeId],
      foreignColumns: [user.id],
      name: 'follow_followee_id_fkey',
    }).onDelete('cascade'),
    primaryKey({ columns: [table.followerId, table.followeeId], name: 'follow_pkey' }),
    index('follow_followee_id_idx').using('btree', table.followeeId),
    check('follow_not_self', sql`${table.followerId} <> ${table.followeeId}`),
  ],
);

export const bookmark = pgTable(
  'bookmark',
  {
    userId: text('user_id').notNull(),
    postId: uuid('post_id').notNull(),
    // Seen only by the person who saved it.
    note: text().default('').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: 'bookmark_user_id_fkey',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.postId],
      foreignColumns: [post.id],
      name: 'bookmark_post_id_fkey',
    }).onDelete('cascade'),
    primaryKey({ columns: [table.userId, table.postId], name: 'bookmark_pkey' }),
    check('bookmark_note_length', sql`char_length(${table.note}) <= 500`),
  ],
);

// Asks to follow a private account. Approving one moves it to `follow`.
export const followRequest = pgTable(
  'follow_request',
  {
    requesterId: text('requester_id').notNull(),
    targetId: text('target_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.requesterId],
      foreignColumns: [user.id],
      name: 'follow_request_requester_id_fkey',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.targetId],
      foreignColumns: [user.id],
      name: 'follow_request_target_id_fkey',
    }).onDelete('cascade'),
    primaryKey({ columns: [table.requesterId, table.targetId], name: 'follow_request_pkey' }),
    index('follow_request_target_id_idx').using('btree', table.targetId, table.createdAt),
    check('follow_request_not_self', sql`${table.requesterId} <> ${table.targetId}`),
  ],
);
