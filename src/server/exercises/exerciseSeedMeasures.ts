import { defaultMeasures } from '../../services/exercises/exerciseMeasures.models.ts';
import { normalizeExerciseName } from '../../services/exercises/exercises.utils.ts';
import { exerciseSeed } from '../../services/exercises/exerciseSeed.models.ts';
import type { DatabaseService } from '../db/database.service.ts';
import { exercises } from '../db/schema.ts';
import { MeasuresService } from '../measures/measures.service.ts';
import { MeasureUsageService } from '../measures/measureUsage.service.ts';

/**
 * Ставит меры существующим упражнениям всех тренеров, в том числе архивным: с названиями стартового набора — его меры,
 * остальным — меры по умолчанию. Вызывается один раз, в транзакции, которая создаёт таблицу мер. Сами упражнения не меняет.
 */
export function setExistingExerciseMeasures(database: DatabaseService): void {
  const seedMeasures = new Map(
    exerciseSeed.map(({ name, measures }) => [normalizeExerciseName(name), measures.map(id => ({ id }))])
  );
  const now = new Date().toISOString();
  const measuresService = new MeasuresService(database, new MeasureUsageService(database));
  const rows = database.db
    .select({ id: exercises.id, trainerId: exercises.trainerId, name: exercises.name })
    .from(exercises)
    .all();

  for (const row of rows) {
    const measures = seedMeasures.get(normalizeExerciseName(row.name)) ?? defaultMeasures;
    measuresService.replaceForExercise(row.trainerId, row.id, measures, now);
  }
}
