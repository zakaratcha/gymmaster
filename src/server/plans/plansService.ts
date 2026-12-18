import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, lt, notExists } from 'drizzle-orm';

import { defaultMeasures, type Measure } from '../../services/exercises/exerciseMeasures.models.ts';
import type {
  PlannedSet,
  PlannedWorkout,
  PlanResponse,
  PlansListPeriod,
  PlansListResponse
} from '../../services/plans/plans.models.ts';
import type { SetValue } from '../../services/setValues/setValues.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { getDb, getSqlite } from '../db/client.ts';
import type { PlannedExerciseRow, PlannedSetRow, PlannedWorkoutRow } from '../db/schema.ts';
import { clients, exercises, plannedExercises, plannedSets, plannedWorkouts, workoutSessions } from '../db/schema.ts';
import { readExerciseMeasures } from '../exercises/exerciseMeasuresStore.ts';
import { insertPlannedSetValues, readPlannedSetValues, resolveSetValues } from '../setValues/setValuesStore.ts';
import { ensureSplitTag } from '../splitTags/splitTagsService.ts';
import {
  type ValidatedCreatePlanInput,
  type ValidatedPlannedExerciseInput,
  type ValidatedUpdatePlanInput
} from './plansMapper.ts';

export class PlanInputError extends Error {}

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

type PlanContentRows = {
  readonly plannedExerciseRows: readonly PlannedExerciseRow[];
  readonly plannedSetRows: readonly PlannedSetRow[];
  /** Значения подходов по `id` подхода. */
  readonly valuesBySet: ReadonlyMap<string, readonly SetValue[]>;
};

function toPublicPlan(
  row: PlannedWorkoutRow,
  { plannedExerciseRows, plannedSetRows, valuesBySet }: PlanContentRows,
  exerciseNames: ReadonlyMap<string, string>,
  measuresByExercise: ReadonlyMap<string, readonly Measure[]>
): PlannedWorkout {
  const setsByExercise = new Map<string, PlannedSet[]>();
  for (const setRow of plannedSetRows) {
    const sets = setsByExercise.get(setRow.plannedExerciseId) ?? [];
    sets.push({ values: valuesBySet.get(setRow.id) ?? [] });
    setsByExercise.set(setRow.plannedExerciseId, sets);
  }

  return {
    id: row.id,
    clientId: row.clientId,
    plannedDate: row.plannedDate,
    splitTag: row.splitTag,
    exercises: plannedExerciseRows.map(plannedExerciseRow => {
      const exerciseName = exerciseNames.get(plannedExerciseRow.exerciseId);
      if (exerciseName === undefined) {
        throw new Error('Failed to load planned exercise');
      }

      return {
        exerciseId: plannedExerciseRow.exerciseId,
        exerciseName,
        measures: measuresByExercise.get(plannedExerciseRow.exerciseId) ?? defaultMeasures,
        sets: setsByExercise.get(plannedExerciseRow.id) ?? []
      };
    })
  };
}

async function hasClient(auth: AuthContext, clientId: string): Promise<boolean> {
  const rows = await getDb()
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.trainerId, auth.trainerId)))
    .limit(1);

  return rows.length > 0;
}

function getPlanRow(auth: AuthContext, clientId: string, planId: string): PlannedWorkoutRow | undefined {
  return getDb()
    .select()
    .from(plannedWorkouts)
    .where(
      and(
        eq(plannedWorkouts.id, planId),
        eq(plannedWorkouts.clientId, clientId),
        eq(plannedWorkouts.trainerId, auth.trainerId)
      )
    )
    .get();
}

/** Синхронная: между чтением подходов, их значений и мер упражнений не встаёт другой запрос. */
function loadPlan(auth: AuthContext, planRow: PlannedWorkoutRow): PlannedWorkout {
  const db = getDb();
  const plannedExerciseRows = db
    .select()
    .from(plannedExercises)
    .where(and(eq(plannedExercises.trainerId, auth.trainerId), eq(plannedExercises.plannedWorkoutId, planRow.id)))
    .orderBy(asc(plannedExercises.position))
    .all();

  const plannedExerciseIds = plannedExerciseRows.map(row => row.id);
  const plannedSetRows =
    plannedExerciseIds.length === 0
      ? []
      : db
          .select()
          .from(plannedSets)
          .where(
            and(eq(plannedSets.trainerId, auth.trainerId), inArray(plannedSets.plannedExerciseId, plannedExerciseIds))
          )
          .orderBy(asc(plannedSets.position))
          .all();

  const exerciseIds = [...new Set(plannedExerciseRows.map(row => row.exerciseId))];
  const exerciseRows =
    exerciseIds.length === 0
      ? []
      : db
          .select()
          .from(exercises)
          .where(and(eq(exercises.trainerId, auth.trainerId), inArray(exercises.id, exerciseIds)))
          .all();

  return toPublicPlan(
    planRow,
    {
      plannedExerciseRows,
      plannedSetRows,
      valuesBySet: readPlannedSetValues(auth.trainerId, plannedExerciseIds)
    },
    new Map(exerciseRows.map(row => [row.id, row.name])),
    readExerciseMeasures(auth.trainerId)
  );
}

async function assertExercisesAvailable(
  auth: AuthContext,
  inputs: readonly ValidatedPlannedExerciseInput[],
  existingExerciseIds: ReadonlySet<string>
): Promise<void> {
  const exerciseIds = [...new Set(inputs.map(input => input.exerciseId))];
  if (exerciseIds.length === 0) {
    return;
  }

  const rows = await getDb()
    .select()
    .from(exercises)
    .where(and(eq(exercises.trainerId, auth.trainerId), inArray(exercises.id, exerciseIds)));
  const exerciseById = new Map(rows.map(row => [row.id, row]));

  for (const input of inputs) {
    const exercise = exerciseById.get(input.exerciseId);
    if (exercise === undefined || (exercise.archivedAt !== null && !existingExerciseIds.has(input.exerciseId))) {
      throw new PlanInputError('Упражнение недоступно');
    }
  }
}

async function listUpcomingPlanRows(auth: AuthContext, clientId: string): Promise<readonly PlannedWorkoutRow[]> {
  return await getDb()
    .select()
    .from(plannedWorkouts)
    .where(
      and(
        eq(plannedWorkouts.trainerId, auth.trainerId),
        eq(plannedWorkouts.clientId, clientId),
        gte(plannedWorkouts.plannedDate, formatLocalDate(new Date()))
      )
    )
    .orderBy(asc(plannedWorkouts.plannedDate), asc(plannedWorkouts.createdAt), asc(plannedWorkouts.id));
}

/** Планы с датой раньше сегодняшней, по которым нет ни идущей, ни завершённой тренировки. */
async function listPastPlanRows(auth: AuthContext, clientId: string): Promise<readonly PlannedWorkoutRow[]> {
  const db = getDb();
  return await db
    .select()
    .from(plannedWorkouts)
    .where(
      and(
        eq(plannedWorkouts.trainerId, auth.trainerId),
        eq(plannedWorkouts.clientId, clientId),
        lt(plannedWorkouts.plannedDate, formatLocalDate(new Date())),
        notExists(
          db
            .select({ id: workoutSessions.id })
            .from(workoutSessions)
            .where(
              and(
                eq(workoutSessions.plannedWorkoutId, plannedWorkouts.id),
                eq(workoutSessions.trainerId, auth.trainerId)
              )
            )
        )
      )
    )
    .orderBy(desc(plannedWorkouts.plannedDate), desc(plannedWorkouts.createdAt), desc(plannedWorkouts.id));
}

export async function listPlans(
  auth: AuthContext,
  clientId: string,
  period: PlansListPeriod
): Promise<PlansListResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const rows = await (period === 'past' ? listPastPlanRows(auth, clientId) : listUpcomingPlanRows(auth, clientId));
  return { plans: rows.map(row => loadPlan(auth, row)) };
}

/** Синхронная: старт тренировки читает план внутри своей транзакции. */
export function getPlanById(auth: AuthContext, clientId: string, planId: string): PlanResponse | undefined {
  const row = getPlanRow(auth, clientId, planId);
  return row === undefined ? undefined : { plan: loadPlan(auth, row) };
}

/** Упражнения плана с подходами и их значениями. Вызывается внутри транзакции записи плана. */
function insertPlannedExercises(
  auth: AuthContext,
  plannedWorkoutId: string,
  inputs: readonly ValidatedPlannedExerciseInput[],
  now: string
): void {
  const db = getDb();
  const { trainerId } = auth;
  const measuresByExercise = readExerciseMeasures(trainerId);

  for (const [exercisePosition, { exerciseId, sets }] of inputs.entries()) {
    const plannedExerciseId = randomUUID();
    const measures = measuresByExercise.get(exerciseId) ?? defaultMeasures;
    db.insert(plannedExercises)
      .values({
        id: plannedExerciseId,
        trainerId,
        plannedWorkoutId,
        exerciseId,
        position: exercisePosition,
        createdAt: now,
        updatedAt: now
      })
      .run();

    for (const [setPosition, set] of sets.entries()) {
      const plannedSetId = randomUUID();
      db.insert(plannedSets)
        .values({
          id: plannedSetId,
          trainerId,
          plannedExerciseId,
          position: setPosition,
          createdAt: now,
          updatedAt: now
        })
        .run();
      insertPlannedSetValues(
        trainerId,
        plannedSetId,
        resolveSetValues(trainerId, { exerciseId, measures }, set.values)
      );
    }
  }
}

export async function createPlan(
  auth: AuthContext,
  clientId: string,
  input: ValidatedCreatePlanInput
): Promise<PlanResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  await assertExercisesAvailable(auth, input.exercises, new Set());
  const db = getDb();
  const id = randomUUID();
  const now = new Date().toISOString();

  // Блокировка записи — сразу: транзакция читает меры упражнений, по которым проверяет значения подходов.
  getSqlite()
    .transaction(() => {
      const splitTag = ensureSplitTag(auth.trainerId, clientId, input.splitTag, now);
      db.insert(plannedWorkouts)
        .values({
          id,
          trainerId: auth.trainerId,
          clientId,
          plannedDate: input.plannedDate,
          splitTag,
          createdAt: now,
          updatedAt: now
        })
        .run();

      insertPlannedExercises(auth, id, input.exercises, now);
    })
    .immediate();

  const row = getPlanRow(auth, clientId, id);
  if (row === undefined) {
    throw new Error('Failed to create plan');
  }

  return { plan: loadPlan(auth, row) };
}

export async function updatePlan(
  auth: AuthContext,
  clientId: string,
  planId: string,
  input: ValidatedUpdatePlanInput
): Promise<PlanResponse | undefined> {
  const existingRow = getPlanRow(auth, clientId, planId);
  if (existingRow === undefined) {
    return undefined;
  }

  if (input.exercises !== undefined) {
    const plan = getPlanById(auth, clientId, planId);
    if (plan === undefined) {
      return undefined;
    }

    const existingCatalogIds = new Set(plan.plan.exercises.map(exercise => exercise.exerciseId));
    await assertExercisesAvailable(auth, input.exercises, existingCatalogIds);
  }

  const db = getDb();
  const patch: {
    plannedDate?: string;
    splitTag?: string;
    updatedAt: string;
  } = { updatedAt: new Date().toISOString() };
  if (input.plannedDate !== undefined) {
    patch.plannedDate = input.plannedDate;
  }
  getSqlite()
    .transaction(() => {
      if (input.splitTag !== undefined) {
        patch.splitTag = ensureSplitTag(auth.trainerId, clientId, input.splitTag, patch.updatedAt);
      }

      db.update(plannedWorkouts)
        .set(patch)
        .where(
          and(
            eq(plannedWorkouts.id, planId),
            eq(plannedWorkouts.clientId, clientId),
            eq(plannedWorkouts.trainerId, auth.trainerId)
          )
        )
        .run();

      if (input.exercises !== undefined) {
        db.delete(plannedExercises)
          .where(and(eq(plannedExercises.trainerId, auth.trainerId), eq(plannedExercises.plannedWorkoutId, planId)))
          .run();

        insertPlannedExercises(auth, planId, input.exercises, patch.updatedAt);
      }
    })
    .immediate();

  const updatedRow = getPlanRow(auth, clientId, planId);
  if (updatedRow === undefined) {
    return undefined;
  }

  return { plan: loadPlan(auth, updatedRow) };
}

export function deletePlan(auth: AuthContext, clientId: string, planId: string): boolean {
  const result = getDb()
    .delete(plannedWorkouts)
    .where(
      and(
        eq(plannedWorkouts.id, planId),
        eq(plannedWorkouts.clientId, clientId),
        eq(plannedWorkouts.trainerId, auth.trainerId)
      )
    )
    .run();

  return result.changes > 0;
}
