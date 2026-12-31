-- Following, plus indexes for the timeline and profile pages.
BEGIN;

CREATE TABLE IF NOT EXISTS follow (
  follower_id text NOT NULL,
  followee_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT follow_pkey PRIMARY KEY (follower_id, followee_id),
  CONSTRAINT follow_follower_id_fkey FOREIGN KEY (follower_id) REFERENCES "user" (id) ON DELETE CASCADE,
  CONSTRAINT follow_followee_id_fkey FOREIGN KEY (followee_id) REFERENCES "user" (id) ON DELETE CASCADE,
  CONSTRAINT follow_not_self CHECK (follower_id <> followee_id)
);

CREATE INDEX IF NOT EXISTS follow_followee_id_idx ON follow (followee_id);
CREATE INDEX IF NOT EXISTS post_author_id_idx ON post (author_id, created_at);
CREATE INDEX IF NOT EXISTS like_liker_id_idx ON "like" (liker_id, created_at);
CREATE INDEX IF NOT EXISTS repost_post_id_idx ON repost (post_id);

COMMIT;
