CREATE TABLE exercise_tags (
  id TEXT PRIMARY KEY,
  trainer_id TEXT NOT NULL REFERENCES trainers(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('muscle_group', 'equipment', 'custom')),
  tag TEXT NOT NULL CHECK(length(trim(tag)) > 0),
  tag_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(exercise_id, kind, tag_key)
);

CREATE INDEX idx_exercise_tags_trainer_kind_key
  ON exercise_tags(trainer_id, kind, tag_key);
