import { and, eq, isNotNull, isNull, or } from 'drizzle-orm';

import { getDb } from '../db/client.ts';
import {
  exercises,
  plannedSetValues,
  sessionExercises,
  sessionSets,
  sessionSetValues,
  workoutSessions
} from '../db/schema.ts';

/** Упражнения, в подходах или целях которых своя мера записана в завершённых тренировках. */
export function findRecordedExercises(
  customMeasureId: string
): readonly { readonly id: string; readonly name: string }[] {
  return getDb()
    .selectDistinct({ id: exercises.id, name: exercises.name })
    .from(sessionSetValues)
    .innerJoin(sessionSets, eq(sessionSets.id, sessionSetValues.sessionSetId))
    .innerJoin(sessionExercises, eq(sessionExercises.id, sessionSets.sessionExerciseId))
    .innerJoin(workoutSessions, eq(workoutSessions.id, sessionExercises.workoutSessionId))
    .innerJoin(exercises, eq(exercises.id, sessionExercises.exerciseId))
    .where(
      and(
        eq(sessionSetValues.customMeasureId, customMeasureId),
        eq(workoutSessions.status, 'completed'),
        or(isNotNull(sessionSetValues.value), isNotNull(sessionSetValues.targetValue))
      )
    )
    .all();
}

/** Своя мера записана хотя бы в одном подходе плана или тренировки. */
export function hasRecordedValues(customMeasureId: string): boolean {
  const db = getDb();
  const planned = db
    .select({ id: plannedSetValues.id })
    .from(plannedSetValues)
    .where(and(eq(plannedSetValues.customMeasureId, customMeasureId), isNotNull(plannedSetValues.value)))
    .limit(1)
    .get();
  if (planned !== undefined) {
    return true;
  }

  const performed = db
    .select({ id: sessionSetValues.id })
    .from(sessionSetValues)
    .where(
      and(
        eq(sessionSetValues.customMeasureId, customMeasureId),
        or(isNotNull(sessionSetValues.value), isNotNull(sessionSetValues.targetValue))
      )
    )
    .limit(1)
    .get();
  return performed !== undefined;
}

/** Убирает пустые значения своей меры из завершённых тренировок: строка ссылается на меру и не дала бы её удалить. */
export function deleteEmptyValues(customMeasureId: string): void {
  getDb()
    .delete(sessionSetValues)
    .where(
      and(
        eq(sessionSetValues.customMeasureId, customMeasureId),
        isNull(sessionSetValues.value),
        isNull(sessionSetValues.targetValue)
      )
    )
    .run();
}
