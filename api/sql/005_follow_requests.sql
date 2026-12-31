-- Follow requests for private accounts.
-- Anyone who followed an account that is private now was never approved, so they become requests.
-- That step runs only the first time, so running this file again changes nothing.
DO $$ BEGIN
  IF to_regclass('follow_request') IS NULL THEN
    CREATE TABLE follow_request (
      requester_id text NOT NULL,
      target_id text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT follow_request_pkey PRIMARY KEY (requester_id, target_id),
      CONSTRAINT follow_request_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES "user" (id) ON DELETE CASCADE,
      CONSTRAINT follow_request_target_id_fkey FOREIGN KEY (target_id) REFERENCES "user" (id) ON DELETE CASCADE,
      CONSTRAINT follow_request_not_self CHECK (requester_id <> target_id)
    );
    CREATE INDEX follow_request_target_id_idx ON follow_request (target_id, created_at);

    INSERT INTO follow_request (requester_id, target_id, created_at)
      SELECT f.follower_id, f.followee_id, f.created_at
      FROM follow f JOIN "user" u ON u.id = f.followee_id WHERE u.private;
    DELETE FROM follow f USING "user" u WHERE u.id = f.followee_id AND u.private;
  END IF;
END $$;
