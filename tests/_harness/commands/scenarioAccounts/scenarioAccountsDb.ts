import { and, count, getTableName, inArray, like, lt, type SQL } from 'drizzle-orm';

import { getDb } from '../../../../src/server/db/client';
import {
  clients,
  clientSplitTags,
  customMeasures,
  exerciseMeasures,
  exercises,
  exerciseTags,
  plannedExercises,
  plannedSets,
  plannedSetValues,
  plannedWorkouts,
  sessionExercises,
  sessions,
  sessionSets,
  sessionSetValues,
  trainers,
  workoutSessions
} from '../../../../src/server/db/schema';

/** Домен email учёток сценария: по нему уборка отличает их от остальных учёток. */
export const SCENARIO_EMAIL_DOMAIN = '@scenario.test';

/** Таблицы данных тренера: всё, что удаляет каскад от `trainers`. */
const trainerDataTables = [
  clients,
  clientSplitTags,
  customMeasures,
  exerciseMeasures,
  exercises,
  exerciseTags,
  plannedExercises,
  plannedSets,
  plannedSetValues,
  plannedWorkouts,
  sessionExercises,
  sessionSets,
  sessionSetValues,
  sessions,
  workoutSessions
] as const;

export type ScenarioAccountsCount = {
  /** Учётки с маркером. */
  readonly accounts: number;
  /** Строки данных этих учёток по таблицам. */
  readonly rows: Readonly<Record<string, number>>;
};

function markerCondition(): SQL {
  return like(trainers.email, `%${SCENARIO_EMAIL_DOMAIN}`);
}

function deleteTrainersWhere(condition: SQL): number {
  return getDb().delete(trainers).where(and(condition, markerCondition())).run().changes;
}

/** Удаляет учётки из списка; учётка без маркера в email не удаляется, даже если попала в список. */
export function deleteScenarioAccountsByEmail(emails: readonly string[]): number {
  if (emails.length === 0) {
    return 0;
  }

  return deleteTrainersWhere(inArray(trainers.email, [...emails]));
}

/** Удаляет учётки с маркером, созданные раньше `boundary`. */
export function deleteScenarioAccountsCreatedBefore(boundary: Date): number {
  return deleteTrainersWhere(lt(trainers.createdAt, boundary.toISOString()));
}

/** Удаляет все учётки с маркером. */
export function deleteAllScenarioAccounts(): number {
  return getDb().delete(trainers).where(markerCondition()).run().changes;
}

/** Считает учётки с маркером и строки их данных, ничего не меняя. */
export function countScenarioAccounts(): ScenarioAccountsCount {
  const db = getDb();
  const markedIds = db.select({ id: trainers.id }).from(trainers).where(markerCondition());
  const accounts = db.select({ value: count() }).from(trainers).where(markerCondition()).get()?.value ?? 0;
  const rows: Record<string, number> = {};
  for (const table of trainerDataTables) {
    rows[getTableName(table)] =
      db.select({ value: count() }).from(table).where(inArray(table.trainerId, markedIds)).get()?.value ?? 0;
  }

  return { accounts, rows };
}
