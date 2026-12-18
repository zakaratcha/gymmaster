ALTER TABLE session_exercises
  ADD COLUMN removed_before INTEGER NOT NULL DEFAULT 0 CHECK(removed_before >= 0);
