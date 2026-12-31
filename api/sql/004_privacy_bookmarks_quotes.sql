-- Private accounts, bookmarks with notes, and quote posts.
BEGIN;

ALTER TABLE "user" ADD COLUMN IF NOT EXISTS private boolean NOT NULL DEFAULT false;

ALTER TABLE post ADD COLUMN IF NOT EXISTS quoted_post_id uuid;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'post_quoted_post_id_fkey') THEN
    ALTER TABLE post ADD CONSTRAINT post_quoted_post_id_fkey FOREIGN KEY (quoted_post_id) REFERENCES post (id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS bookmark (
  user_id text NOT NULL,
  post_id uuid NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT bookmark_pkey PRIMARY KEY (user_id, post_id),
  CONSTRAINT bookmark_user_id_fkey FOREIGN KEY (user_id) REFERENCES "user" (id) ON DELETE CASCADE,
  CONSTRAINT bookmark_post_id_fkey FOREIGN KEY (post_id) REFERENCES post (id) ON DELETE CASCADE,
  CONSTRAINT bookmark_note_length CHECK (char_length(note) <= 500)
);

COMMIT;
