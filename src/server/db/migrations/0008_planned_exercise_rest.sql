ALTER TABLE planned_exercises
  ADD COLUMN rest_seconds INTEGER CHECK(rest_seconds IS NULL OR rest_seconds BETWEEN 1 AND 3600);
