import { normalizeExerciseName } from '../../services/exercises/exercises.utils.ts';
import { exerciseSeed } from '../../services/exercises/exerciseSeed.models.ts';
import type { DatabaseService } from '../db/database.service.ts';
import { exercises } from '../db/schema.ts';
import { ExerciseTagsService } from './exerciseTags.service.ts';

/**
 * Размечает существующие упражнения всех тренеров с названиями стартового набора, в том числе архивные.
 * Вызывается один раз, в транзакции, которая создаёт таблицу тегов: тегов ещё нет ни у кого. Сами упражнения не меняет.
 */
export function tagExistingSeedExercises(database: DatabaseService): void {
  const seedByName = new Map(exerciseSeed.map(item => [normalizeExerciseName(item.name), item]));
  const now = new Date().toISOString();
  const exerciseTags = new ExerciseTagsService(database);
  const rows = database.db
    .select({ id: exercises.id, trainerId: exercises.trainerId, name: exercises.name })
    .from(exercises)
    .all();

  for (const row of rows) {
    const seed = seedByName.get(normalizeExerciseName(row.name));
    if (seed !== undefined) {
      exerciseTags.replaceForExercise(
        row.trainerId,
        row.id,
        { muscleGroups: seed.muscleGroups, equipment: seed.equipment },
        now
      );
    }
  }
}
