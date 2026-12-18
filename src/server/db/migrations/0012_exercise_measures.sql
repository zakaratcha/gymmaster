CREATE TABLE custom_measures (
  id TEXT PRIMARY KEY,
  trainer_id TEXT NOT NULL REFERENCES trainers(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  name_key TEXT NOT NULL,
  unit TEXT,
  kind TEXT NOT NULL CHECK(kind IN ('integer', 'decimal', 'time')),
  created_at TEXT NOT NULL,
  UNIQUE(trainer_id, name_key)
);

CREATE TABLE exercise_measures (
  id TEXT PRIMARY KEY,
  trainer_id TEXT NOT NULL REFERENCES trainers(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK(position >= 0),
  ready_measure TEXT,
  custom_measure_id TEXT REFERENCES custom_measures(id),
  created_at TEXT NOT NULL,
  CHECK((ready_measure IS NULL) <> (custom_measure_id IS NULL)),
  UNIQUE(exercise_id, position),
  UNIQUE(exercise_id, ready_measure),
  UNIQUE(exercise_id, custom_measure_id)
);

CREATE INDEX idx_exercise_measures_trainer_exercise
  ON exercise_measures(trainer_id, exercise_id);
