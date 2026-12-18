import { and, eq } from 'drizzle-orm';

import { getDb } from '../db/client.ts';
import { plannedExercises, sessionExercises } from '../db/schema.ts';

/**
 * Упражнения тренера, которые есть хотя бы в одном плане или тренировке; с `exerciseId` проверяется только оно.
 * Синхронная: удаление вызывает её внутри своей транзакции.
 */
export function findUsedExerciseIds(trainerId: string, exerciseId?: string): ReadonlySet<string> {
  const db = getDb();
  const planned = db
    .selectDistinct({ exerciseId: plannedExercises.exerciseId })
    .from(plannedExercises)
    .where(
      and(
        eq(plannedExercises.trainerId, trainerId),
        exerciseId === undefined ? undefined : eq(plannedExercises.exerciseId, exerciseId)
      )
    )
    .all();
  const performed = db
    .selectDistinct({ exerciseId: sessionExercises.exerciseId })
    .from(sessionExercises)
    .where(
      and(
        eq(sessionExercises.trainerId, trainerId),
        exerciseId === undefined ? undefined : eq(sessionExercises.exerciseId, exerciseId)
      )
    )
    .all();

  return new Set([...planned, ...performed].map(row => row.exerciseId));
}
