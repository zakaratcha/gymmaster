ALTER TABLE session_sets
  ADD COLUMN status TEXT NOT NULL DEFAULT 'done' CHECK(status IN ('pending', 'done', 'skipped'));

ALTER TABLE session_sets
  ADD COLUMN target_reps INTEGER CHECK(target_reps IS NULL OR target_reps > 0);

ALTER TABLE session_sets
  ADD COLUMN target_weight_kg REAL CHECK(target_weight_kg IS NULL OR target_weight_kg >= 0);
