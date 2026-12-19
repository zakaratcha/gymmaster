import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';

import type { PlannedWorkout, PlansListResponse } from '../../../../src/services/plans/plans.models';
import type { SetValueInput } from '../../../../src/services/setValues/setValues.models';
import type {
  WorkoutSession,
  WorkoutSessionActiveResponse,
  WorkoutSessionLatestCompletedResponse,
  WorkoutSessionSetStatus
} from '../../../../src/services/workoutSessions/workoutSessions.models';
import type { WeightRepsSet } from '../../utils/setValues';
import {
  createLegacySetsDatabase,
  ensureExercise,
  getJson,
  LEGACY_MIGRATIONS,
  type LegacySetsDatabase,
  loginLegacyTrainer,
  openDatabase
} from './legacySetsDatabase';
import { type ProductionServer, productionServerUrl } from './productionServer';

/**
 * Миграции схемы, где повторы, вес и цель — колонки подхода, а у упражнений уже есть меры. `0009` удаляет колонку, которой
 * в нынешней `0004` нет.
 */
const SET_COLUMNS_MIGRATIONS = [
  ...LEGACY_MIGRATIONS,
  '0007_session_set_status.sql',
  '0010_session_exercise_removed_before.sql',
  '0011_exercise_tags.sql',
  '0012_exercise_measures.sql'
] as const;

/** База прежней версии с одним клиентом. */
export type SetColumnsDatabase = LegacySetsDatabase & {
  readonly clientId: string;
  planId?: string;
};

/** Подход колонками прежней схемы; без цели — `target` `null`. */
export type ColumnSet = {
  readonly exerciseName: string;
  readonly set: WeightRepsSet;
  readonly status: WorkoutSessionSetStatus;
  readonly target: WeightRepsSet | null;
};

export type SetColumnsResponses = {
  readonly plan?: PlannedWorkout;
  readonly active: WorkoutSession | null;
  readonly completed: WorkoutSession | null;
};

function inTransaction(server: ProductionServer, write: (db: Database.Database, now: string) => void): void {
  const db = openDatabase(server);
  try {
    db.transaction(() => {
      write(db, new Date().toISOString());
    })();
  } finally {
    db.close();
  }
}

export async function createSetColumnsDatabase(server: ProductionServer): Promise<SetColumnsDatabase> {
  const legacy = await createLegacySetsDatabase(server, SET_COLUMNS_MIGRATIONS);
  const clientId = randomUUID();
  inTransaction(server, (db, now) => {
    db.prepare(
      'INSERT INTO clients (id, trainer_id, name, notes, body_weight_kg, created_at, updated_at) VALUES (?, ?, ?, NULL, NULL, ?, ?)'
    ).run(clientId, legacy.trainerId, 'Анна', now, now);
  });

  return { ...legacy, clientId };
}

/** Упражнение с готовыми мерами по порядку. */
export function insertExerciseWithMeasures(
  server: ProductionServer,
  database: SetColumnsDatabase,
  name: string,
  measureIds: readonly string[]
): void {
  inTransaction(server, (db, now) => {
    const exerciseId = ensureExercise(db, database, name, now);
    const insertMeasure = db.prepare(
      `INSERT INTO exercise_measures (id, trainer_id, exercise_id, position, ready_measure, custom_measure_id, created_at)
        VALUES (?, ?, ?, ?, ?, NULL, ?)`
    );
    for (const [position, measureId] of measureIds.entries()) {
      insertMeasure.run(randomUUID(), database.trainerId, exerciseId, position, measureId, now);
    }
  });
}

function requireExerciseId(database: SetColumnsDatabase, name: string): string {
  const id = database.exerciseIds.get(name);
  if (id === undefined) {
    throw new Error(`В базе прежней версии нет упражнения «${name}»`);
  }

  return id;
}

/** План: каждая строка — упражнение с одним подходом. */
export function insertColumnPlan(
  server: ProductionServer,
  database: SetColumnsDatabase,
  sets: readonly Pick<ColumnSet, 'exerciseName' | 'set'>[]
): void {
  const planId = randomUUID();
  const { trainerId, clientId } = database;
  inTransaction(server, (db, now) => {
    db.prepare(
      `INSERT INTO planned_workouts (id, trainer_id, client_id, planned_date, split_tag, created_at, updated_at)
        VALUES (?, ?, ?, '2099-12-31', 'ноги', ?, ?)`
    ).run(planId, trainerId, clientId, now, now);
    for (const [position, { exerciseName, set }] of sets.entries()) {
      const plannedExerciseId = randomUUID();
      db.prepare(
        `INSERT INTO planned_exercises (id, trainer_id, planned_workout_id, exercise_id, position, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(plannedExerciseId, trainerId, planId, requireExerciseId(database, exerciseName), position, now, now);
      db.prepare(
        `INSERT INTO planned_sets (id, trainer_id, planned_exercise_id, position, reps, weight_kg, created_at, updated_at)
          VALUES (?, ?, ?, 0, ?, ?, ?, ?)`
      ).run(randomUUID(), trainerId, plannedExerciseId, set.reps, set.weightKg, now, now);
    }
  });
  database.planId = planId;
}

/** Тренировка: каждая строка — упражнение с одним подходом; идущая начата с плана базы. */
export function insertColumnWorkout(
  server: ProductionServer,
  database: SetColumnsDatabase,
  status: 'completed' | 'in_progress',
  sets: readonly ColumnSet[]
): void {
  const sessionId = randomUUID();
  const { trainerId, clientId } = database;
  inTransaction(server, (db, now) => {
    const completed = status === 'completed';
    db.prepare(
      `INSERT INTO workout_sessions
        (id, trainer_id, client_id, planned_workout_id, split_tag, status, started_at, completed_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'ноги', ?, ?, ?, ?, ?)`
    ).run(
      sessionId,
      trainerId,
      clientId,
      completed ? null : (database.planId ?? null),
      status,
      now,
      completed ? now : null,
      now,
      now
    );
    for (const [position, { exerciseName, set, status: setStatus, target }] of sets.entries()) {
      const sessionExerciseId = randomUUID();
      db.prepare(
        `INSERT INTO session_exercises (id, trainer_id, workout_session_id, exercise_id, position, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(sessionExerciseId, trainerId, sessionId, requireExerciseId(database, exerciseName), position, now, now);
      db.prepare(
        `INSERT INTO session_sets
          (id, trainer_id, session_exercise_id, position, reps, weight_kg, status, target_reps, target_weight_kg, created_at, updated_at)
          VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        randomUUID(),
        trainerId,
        sessionExerciseId,
        set.reps,
        set.weightKg,
        setStatus,
        target?.reps ?? null,
        target?.weightKg ?? null,
        now,
        now
      );
    }
  });
}

function clientPath({ clientId }: SetColumnsDatabase): string {
  return `/api/clients/${encodeURIComponent(clientId)}`;
}

/** Вход тренера базы и GET плана, идущей и последней завершённой тренировки клиента. */
export async function readSetColumnsResponses(
  server: ProductionServer,
  database: SetColumnsDatabase
): Promise<SetColumnsResponses> {
  const cookie = await loginLegacyTrainer(server, database);
  const path = clientPath(database);
  const { plans } = await getJson<PlansListResponse>(server, cookie, `${path}/plans`);
  const active = await getJson<WorkoutSessionActiveResponse>(server, cookie, `${path}/workout-sessions/active`);
  const completed = await getJson<WorkoutSessionLatestCompletedResponse>(
    server,
    cookie,
    `${path}/workout-sessions/latest-completed`
  );
  return {
    plan: plans.find(({ id }) => id === database.planId),
    active: active.workoutSession,
    completed: completed.workoutSession
  };
}

/** Вход тренера базы и PATCH плана: в нём остаётся одно упражнение с одним подходом. */
export async function updateColumnPlan(
  server: ProductionServer,
  database: SetColumnsDatabase,
  exerciseName: string,
  values: readonly SetValueInput[]
): Promise<void> {
  const cookie = await loginLegacyTrainer(server, database);
  const url = `${productionServerUrl(server)}${clientPath(database)}/plans/${encodeURIComponent(database.planId ?? '')}`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ exercises: [{ exerciseId: requireExerciseId(database, exerciseName), sets: [{ values }] }] })
  });
  if (!response.ok) {
    throw new Error(`PATCH плана ответил ${String(response.status)}: ${await response.text()}`);
  }
}
