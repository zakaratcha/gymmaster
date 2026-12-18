CREATE TABLE planned_set_values (
  id TEXT PRIMARY KEY,
  trainer_id TEXT NOT NULL REFERENCES trainers(id) ON DELETE CASCADE,
  planned_set_id TEXT NOT NULL REFERENCES planned_sets(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK(position >= 0),
  ready_measure TEXT,
  custom_measure_id TEXT REFERENCES custom_measures(id),
  value REAL CHECK(value IS NULL OR value >= 0),
  CHECK((ready_measure IS NULL) <> (custom_measure_id IS NULL)),
  UNIQUE(planned_set_id, position),
  UNIQUE(planned_set_id, ready_measure),
  UNIQUE(planned_set_id, custom_measure_id)
);

CREATE INDEX idx_planned_set_values_custom_measure
  ON planned_set_values(custom_measure_id);

CREATE TABLE session_set_values (
  id TEXT PRIMARY KEY,
  trainer_id TEXT NOT NULL REFERENCES trainers(id) ON DELETE CASCADE,
  session_set_id TEXT NOT NULL REFERENCES session_sets(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK(position >= 0),
  ready_measure TEXT,
  custom_measure_id TEXT REFERENCES custom_measures(id),
  value REAL CHECK(value IS NULL OR value >= 0),
  target_value REAL CHECK(target_value IS NULL OR target_value >= 0),
  CHECK((ready_measure IS NULL) <> (custom_measure_id IS NULL)),
  UNIQUE(session_set_id, position),
  UNIQUE(session_set_id, ready_measure),
  UNIQUE(session_set_id, custom_measure_id)
);

CREATE INDEX idx_session_set_values_custom_measure
  ON session_set_values(custom_measure_id);

CREATE TEMP TABLE default_set_measures AS
  SELECT 0 AS position, 'weight' AS ready_measure
  UNION ALL
  SELECT 1, 'reps';

-- Меры подходов планов и идущих тренировок. Упражнение без записанных мер читается с мерами по умолчанию.
CREATE TEMP TABLE current_set_measures AS
  SELECT exercise_id, position, ready_measure, custom_measure_id
  FROM exercise_measures
  UNION ALL
  SELECT exercises.id, defaults.position, defaults.ready_measure, NULL
  FROM exercises
  CROSS JOIN default_set_measures AS defaults
  WHERE NOT EXISTS (SELECT 1 FROM exercise_measures WHERE exercise_measures.exercise_id = exercises.id);

INSERT INTO planned_set_values
  (id, trainer_id, planned_set_id, position, ready_measure, custom_measure_id, value)
SELECT
  lower(hex(randomblob(16))),
  planned_sets.trainer_id,
  planned_sets.id,
  measures.position,
  measures.ready_measure,
  measures.custom_measure_id,
  CASE measures.ready_measure WHEN 'weight' THEN planned_sets.weight_kg WHEN 'reps' THEN planned_sets.reps END
FROM planned_sets
JOIN planned_exercises ON planned_exercises.id = planned_sets.planned_exercise_id
JOIN current_set_measures AS measures ON measures.exercise_id = planned_exercises.exercise_id;

INSERT INTO session_set_values
  (id, trainer_id, session_set_id, position, ready_measure, custom_measure_id, value, target_value)
SELECT
  lower(hex(randomblob(16))),
  session_sets.trainer_id,
  session_sets.id,
  measures.position,
  measures.ready_measure,
  measures.custom_measure_id,
  CASE measures.ready_measure WHEN 'weight' THEN session_sets.weight_kg WHEN 'reps' THEN session_sets.reps END,
  CASE measures.ready_measure
    WHEN 'weight' THEN session_sets.target_weight_kg
    WHEN 'reps' THEN session_sets.target_reps
  END
FROM session_sets
JOIN session_exercises ON session_exercises.id = session_sets.session_exercise_id
JOIN workout_sessions ON workout_sessions.id = session_exercises.workout_session_id
JOIN current_set_measures AS measures ON measures.exercise_id = session_exercises.exercise_id
WHERE workout_sessions.status = 'in_progress';

-- Завершённая тренировка сохраняет повторы и вес при любых мерах упражнения.
INSERT INTO session_set_values
  (id, trainer_id, session_set_id, position, ready_measure, custom_measure_id, value, target_value)
SELECT
  lower(hex(randomblob(16))),
  session_sets.trainer_id,
  session_sets.id,
  measures.position,
  measures.ready_measure,
  NULL,
  CASE measures.ready_measure WHEN 'weight' THEN session_sets.weight_kg ELSE session_sets.reps END,
  CASE measures.ready_measure WHEN 'weight' THEN session_sets.target_weight_kg ELSE session_sets.target_reps END
FROM session_sets
JOIN session_exercises ON session_exercises.id = session_sets.session_exercise_id
JOIN workout_sessions ON workout_sessions.id = session_exercises.workout_session_id
CROSS JOIN default_set_measures AS measures
WHERE workout_sessions.status = 'completed';

DROP TABLE current_set_measures;
DROP TABLE default_set_measures;

ALTER TABLE session_sets
  ADD COLUMN planned INTEGER NOT NULL DEFAULT 0 CHECK(planned IN (0, 1));

UPDATE session_sets
SET planned = 1
WHERE target_reps IS NOT NULL AND target_weight_kg IS NOT NULL;

ALTER TABLE planned_sets DROP COLUMN reps;
ALTER TABLE planned_sets DROP COLUMN weight_kg;
ALTER TABLE session_sets DROP COLUMN reps;
ALTER TABLE session_sets DROP COLUMN weight_kg;
ALTER TABLE session_sets DROP COLUMN target_reps;
ALTER TABLE session_sets DROP COLUMN target_weight_kg;
