import { normalizeExerciseName } from '../../services/exercises/exercises.utils.ts';
import { exerciseSeed } from '../../services/exercises/exerciseSeed.models.ts';
import { getDb } from '../db/client.ts';
import { exercises } from '../db/schema.ts';
import { replaceExerciseTags } from './exerciseTagsStore.ts';

/**
 * Размечает существующие упражнения всех тренеров с названиями стартового набора, в том числе архивные.
 * Вызывается один раз, в транзакции, которая создаёт таблицу тегов: тегов ещё нет ни у кого. Сами упражнения не меняет.
 */
export function tagExistingSeedExercises(): void {
  const seedByName = new Map(exerciseSeed.map(item => [normalizeExerciseName(item.name), item]));
  const now = new Date().toISOString();
  const rows = getDb()
    .select({ id: exercises.id, trainerId: exercises.trainerId, name: exercises.name })
    .from(exercises)
    .all();

  for (const row of rows) {
    const seed = seedByName.get(normalizeExerciseName(row.name));
    if (seed !== undefined) {
      replaceExerciseTags(row.trainerId, row.id, { muscleGroups: seed.muscleGroups, equipment: seed.equipment }, now);
    }
  }
}
