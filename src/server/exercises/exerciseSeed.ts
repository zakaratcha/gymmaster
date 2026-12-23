import { randomUUID } from 'node:crypto';

import { exerciseSeed } from '../../services/exercises/exerciseSeed.models.ts';
import { getDb } from '../db/client.ts';
import { exercises } from '../db/schema.ts';
import { replaceExerciseMeasures } from '../measures/measures.bridge.ts';
import { replaceExerciseTags } from './exerciseTagsStore.ts';

/** Вставляет стартовый справочник с тегами и мерами. Синхронная: вызывается внутри транзакции создания учётки. */
export function insertExerciseSeed(trainerId: string, now: string): void {
  const db = getDb();
  for (const { name, muscleGroups, equipment, measures } of exerciseSeed) {
    const id = randomUUID();
    db.insert(exercises)
      .values({ id, trainerId, name, notes: null, archivedAt: null, createdAt: now, updatedAt: now })
      .run();
    replaceExerciseTags(trainerId, id, { muscleGroups, equipment }, now);
    replaceExerciseMeasures(
      trainerId,
      id,
      measures.map(measureId => ({ id: measureId })),
      now
    );
  }
}

export { exerciseSeedNames } from '../../services/exercises/exerciseSeed.models.ts';
