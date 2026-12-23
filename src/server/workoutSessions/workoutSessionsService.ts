import { randomUUID } from 'node:crypto';
import { and, asc, count, countDistinct, desc, eq, inArray, lt, ne, type SQL, sql } from 'drizzle-orm';

import {
  defaultMeasures,
  type Measure,
  type ReadyMeasureId
} from '../../services/exercises/exerciseMeasures.models.ts';
import type { PlannedWorkout } from '../../services/plans/plans.models.ts';
import { toSplitTagKey } from '../../services/splitTags/splitTags.utils.ts';
import type {
  ActiveWorkoutSessionsResponse,
  CompletedWorkoutSessionsResponse,
  UnmarkedSetsChoice,
  WorkoutSession,
  WorkoutSessionActiveResponse,
  WorkoutSessionExercise,
  WorkoutSessionLatestCompletedResponse,
  WorkoutSessionPreviousResponse,
  WorkoutSessionResponse,
  WorkoutSessionSet,
  WorkoutSessionSetStatus
} from '../../services/workoutSessions/workoutSessions.models.ts';
import { isUnmarkedExercise } from '../../services/workoutSessions/workoutSets.utils.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { getDb, getSqlite } from '../db/client.ts';
import type { SessionExerciseRow, SessionSetRow, WorkoutSessionRow } from '../db/schema.ts';
import { clients, exercises, sessionExercises, sessionSets, sessionSetValues, workoutSessions } from '../db/schema.ts';
import { readExerciseMeasures } from '../measures/measures.bridge.ts';
import { getPlanById } from '../plans/plans.bridge.ts';
import {
  assertDoneSetFilled,
  insertSessionSetValues,
  readSessionSetValues,
  resolveSetValues
} from '../setValues/setValues.bridge.ts';
import type { SessionSetValues } from '../setValues/setValues.mapper.ts';
import { ensureSplitTag } from '../splitTags/splitTags.bridge.ts';
import {
  type ValidatedCreateWorkoutSessionInput,
  type ValidatedUpdateWorkoutSessionInput
} from './workoutSessionsMapper.ts';

export class WorkoutSessionInputError extends Error {}

const INVALID_SET = 'Некорректный подход';
const UNPLANNED_SET_STATUS = 'Отметить или пропустить можно только запланированный подход';

/** Подход тренировки до сохранения факта: упражнение справочника, состояние, значения и цель. */
type StoredSet = SessionSetValues & {
  readonly exerciseId: string;
  readonly status: WorkoutSessionSetStatus;
  readonly planned: number;
};

type ResolvedSet = SessionSetValues & {
  readonly id: string;
  readonly status: WorkoutSessionSetStatus;
  /** 1 — у подхода есть цель плана. */
  readonly planned: number;
};

type SessionContentRows = {
  readonly sessionExerciseRows: readonly SessionExerciseRow[];
  readonly sessionSetRows: readonly SessionSetRow[];
  /** Значения подходов и целей по `id` подхода. */
  readonly valuesBySet: ReadonlyMap<string, SessionSetValues>;
};

export class WorkoutSessionAlreadyInProgressError extends Error {
  constructor() {
    super('workout_session_already_in_progress');
  }
}

export class WorkoutSessionCompletedError extends Error {
  constructor() {
    super('workout_session_completed');
  }
}

function toPublicWorkoutSession(
  row: WorkoutSessionRow,
  { sessionExerciseRows, sessionSetRows, valuesBySet }: SessionContentRows,
  exerciseNames: ReadonlyMap<string, string>,
  measuresByExercise: ReadonlyMap<string, readonly Measure[]>,
  plan: PlannedWorkout | null
): WorkoutSession {
  const setsByExercise = new Map<string, WorkoutSessionSet[]>();
  for (const setRow of sessionSetRows) {
    const sets = setsByExercise.get(setRow.sessionExerciseId) ?? [];
    const stored = valuesBySet.get(setRow.id);
    sets.push({
      id: setRow.id,
      values: stored?.values ?? [],
      status: setRow.status,
      target: setRow.planned === 1 ? { values: stored?.targetValues ?? [] } : null
    });
    setsByExercise.set(setRow.sessionExerciseId, sets);
  }

  const sessionExercises: WorkoutSessionExercise[] = sessionExerciseRows.map(sessionExerciseRow => {
    const exerciseName = exerciseNames.get(sessionExerciseRow.exerciseId);
    if (exerciseName === undefined) {
      throw new Error('Failed to load session exercise');
    }

    return {
      exerciseId: sessionExerciseRow.exerciseId,
      exerciseName,
      measures: measuresByExercise.get(sessionExerciseRow.exerciseId) ?? defaultMeasures,
      sets: setsByExercise.get(sessionExerciseRow.id) ?? [],
      ...(sessionExerciseRow.removedBefore > 0 ? { removedBefore: sessionExerciseRow.removedBefore } : {})
    };
  });

  return {
    id: row.id,
    clientId: row.clientId,
    ...(row.plannedWorkoutId === null ? {} : { plannedWorkoutId: row.plannedWorkoutId }),
    splitTag: row.splitTag,
    status: row.status,
    startedAt: row.startedAt,
    ...(row.completedAt === null ? {} : { completedAt: row.completedAt }),
    exercises: sessionExercises,
    plan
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

async function getWorkoutSessionRow(
  auth: AuthContext,
  clientId: string,
  sessionId: string
): Promise<WorkoutSessionRow | undefined> {
  const rows = await getDb()
    .select()
    .from(workoutSessions)
    .where(
      and(
        eq(workoutSessions.id, sessionId),
        eq(workoutSessions.clientId, clientId),
        eq(workoutSessions.trainerId, auth.trainerId)
      )
    )
    .limit(1);

  return rows[0];
}

async function getWorkoutSessionRowByStatus(
  auth: AuthContext,
  clientId: string,
  status: 'in_progress' | 'completed'
): Promise<WorkoutSessionRow | undefined> {
  const rows = await getDb()
    .select()
    .from(workoutSessions)
    .where(
      and(
        eq(workoutSessions.clientId, clientId),
        eq(workoutSessions.trainerId, auth.trainerId),
        eq(workoutSessions.status, status)
      )
    )
    .orderBy(
      status === 'completed' ? desc(workoutSessions.completedAt) : desc(workoutSessions.startedAt),
      desc(workoutSessions.startedAt),
      desc(workoutSessions.createdAt),
      desc(workoutSessions.id)
    )
    .limit(1);

  return rows[0];
}

async function findPreviousWorkoutSessionRow(
  auth: AuthContext,
  current: WorkoutSessionRow,
  completedAt: string
): Promise<WorkoutSessionRow | undefined> {
  // completedAt пишется через toISOString(): лексикографический порядок совпадает с хронологическим.
  const rows = await getDb()
    .select()
    .from(workoutSessions)
    .where(
      and(
        eq(workoutSessions.trainerId, auth.trainerId),
        eq(workoutSessions.clientId, current.clientId),
        eq(workoutSessions.status, 'completed'),
        eq(workoutSessions.splitTag, current.splitTag),
        lt(workoutSessions.completedAt, completedAt),
        ne(workoutSessions.id, current.id)
      )
    )
    .orderBy(
      desc(workoutSessions.completedAt),
      desc(workoutSessions.startedAt),
      desc(workoutSessions.createdAt),
      desc(workoutSessions.id)
    )
    .limit(1);

  return rows[0];
}

/** Синхронная: между чтением подходов, их значений и мер упражнений не встаёт другой запрос. */
function loadWorkoutSession(auth: AuthContext, row: WorkoutSessionRow): WorkoutSession {
  const db = getDb();
  const sessionExerciseRows = db
    .select()
    .from(sessionExercises)
    .where(and(eq(sessionExercises.trainerId, auth.trainerId), eq(sessionExercises.workoutSessionId, row.id)))
    .orderBy(asc(sessionExercises.position))
    .all();

  const sessionExerciseIds = sessionExerciseRows.map(sessionExerciseRow => sessionExerciseRow.id);
  const sessionSetRows =
    sessionExerciseIds.length === 0
      ? []
      : db
          .select()
          .from(sessionSets)
          .where(
            and(eq(sessionSets.trainerId, auth.trainerId), inArray(sessionSets.sessionExerciseId, sessionExerciseIds))
          )
          .orderBy(asc(sessionSets.position))
          .all();

  const exerciseIds = [...new Set(sessionExerciseRows.map(sessionExerciseRow => sessionExerciseRow.exerciseId))];
  const exerciseRows =
    exerciseIds.length === 0
      ? []
      : db
          .select()
          .from(exercises)
          .where(and(eq(exercises.trainerId, auth.trainerId), inArray(exercises.id, exerciseIds)))
          .all();

  const plan =
    row.plannedWorkoutId === null ? null : (getPlanById(auth, row.clientId, row.plannedWorkoutId)?.plan ?? null);

  return toPublicWorkoutSession(
    row,
    {
      sessionExerciseRows,
      sessionSetRows,
      valuesBySet: readSessionSetValues(auth.trainerId, sessionExerciseIds)
    },
    new Map(exerciseRows.map(exerciseRow => [exerciseRow.id, exerciseRow.name])),
    readExerciseMeasures(auth.trainerId),
    plan
  );
}

async function assertExercisesAvailable(
  auth: AuthContext,
  sessionId: string,
  inputs: readonly ValidatedUpdateWorkoutSessionInput['exercises'][number][]
): Promise<void> {
  const existingRows = await getDb()
    .select({ exerciseId: sessionExercises.exerciseId })
    .from(sessionExercises)
    .where(and(eq(sessionExercises.trainerId, auth.trainerId), eq(sessionExercises.workoutSessionId, sessionId)));
  const existingExerciseIds = new Set(existingRows.map(row => row.exerciseId));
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
      throw new WorkoutSessionInputError('Упражнение недоступно');
    }
  }
}

function isActiveSessionUniqueError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const code: unknown = Reflect.get(error, 'code');
  return (
    code === 'SQLITE_CONSTRAINT_UNIQUE' &&
    (error.message.includes('workout_sessions.trainer_id') ||
      error.message.includes('uq_workout_sessions_trainer_client_active'))
  );
}

export async function listActiveWorkoutSessions(auth: AuthContext): Promise<ActiveWorkoutSessionsResponse> {
  const rows = await getDb()
    .select({
      id: workoutSessions.id,
      clientId: workoutSessions.clientId,
      clientName: clients.name,
      splitTag: workoutSessions.splitTag,
      startedAt: workoutSessions.startedAt
    })
    .from(workoutSessions)
    .innerJoin(clients, and(eq(clients.id, workoutSessions.clientId), eq(clients.trainerId, auth.trainerId)))
    .where(and(eq(workoutSessions.trainerId, auth.trainerId), eq(workoutSessions.status, 'in_progress')))
    .orderBy(asc(workoutSessions.startedAt), asc(workoutSessions.createdAt), asc(workoutSessions.id));

  return {
    workoutSessions: rows.map(row => ({
      id: row.id,
      clientId: row.clientId,
      clientName: row.clientName,
      splitTag: row.splitTag,
      startedAt: row.startedAt
    }))
  };
}

export async function getActiveWorkoutSession(
  auth: AuthContext,
  clientId: string
): Promise<WorkoutSessionActiveResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const row = await getWorkoutSessionRowByStatus(auth, clientId, 'in_progress');
  return { workoutSession: row === undefined ? null : loadWorkoutSession(auth, row) };
}

export async function getLatestCompletedWorkoutSession(
  auth: AuthContext,
  clientId: string
): Promise<WorkoutSessionLatestCompletedResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const row = await getWorkoutSessionRowByStatus(auth, clientId, 'completed');
  return { workoutSession: row === undefined ? null : loadWorkoutSession(auth, row) };
}

/** Значение готовой меры подхода подзапросом: соединение с таблицей значений умножило бы число подходов на число мер. */
function setValueOf(measureId: ReadyMeasureId): SQL {
  return sql`(select ${sessionSetValues.value} from ${sessionSetValues} where ${sessionSetValues.sessionSetId} = ${sessionSets.id} and ${sessionSetValues.readyMeasure} = ${measureId})`;
}

export async function listCompletedWorkoutSessions(
  auth: AuthContext,
  clientId: string,
  splitTag?: string
): Promise<CompletedWorkoutSessionsResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const rows = await getDb()
    .select({
      id: workoutSessions.id,
      splitTag: workoutSessions.splitTag,
      completedAt: workoutSessions.completedAt,
      exerciseCount: countDistinct(sessionExercises.id),
      setCount: count(sessionSets.id),
      volumeKg: sql<number>`coalesce(sum(${setValueOf('reps')} * ${setValueOf('weight')}), 0)`
    })
    .from(workoutSessions)
    .leftJoin(
      sessionExercises,
      and(eq(sessionExercises.workoutSessionId, workoutSessions.id), eq(sessionExercises.trainerId, auth.trainerId))
    )
    .leftJoin(
      sessionSets,
      and(eq(sessionSets.sessionExerciseId, sessionExercises.id), eq(sessionSets.trainerId, auth.trainerId))
    )
    .where(
      and(
        eq(workoutSessions.trainerId, auth.trainerId),
        eq(workoutSessions.clientId, clientId),
        eq(workoutSessions.status, 'completed')
      )
    )
    .groupBy(workoutSessions.id)
    .orderBy(
      desc(workoutSessions.completedAt),
      desc(workoutSessions.startedAt),
      desc(workoutSessions.createdAt),
      desc(workoutSessions.id)
    );

  const splitTagKey = splitTag === undefined ? '' : toSplitTagKey(splitTag);

  return {
    workoutSessions: rows.flatMap(row => {
      if (row.completedAt === null || (splitTagKey.length > 0 && toSplitTagKey(row.splitTag) !== splitTagKey)) {
        return [];
      }

      return [
        {
          id: row.id,
          splitTag: row.splitTag,
          completedAt: row.completedAt,
          exerciseCount: row.exerciseCount,
          setCount: row.setCount,
          volumeKg: row.volumeKg
        }
      ];
    })
  };
}

export async function getWorkoutSessionById(
  auth: AuthContext,
  clientId: string,
  sessionId: string
): Promise<WorkoutSessionResponse | undefined> {
  const row = await getWorkoutSessionRow(auth, clientId, sessionId);
  if (row === undefined) {
    return undefined;
  }

  return { workoutSession: loadWorkoutSession(auth, row) };
}

export async function getPreviousWorkoutSession(
  auth: AuthContext,
  clientId: string,
  sessionId: string
): Promise<WorkoutSessionPreviousResponse | undefined> {
  const current = await getWorkoutSessionRow(auth, clientId, sessionId);
  if (current === undefined) {
    return undefined;
  }

  if (current.status !== 'completed' || current.completedAt === null) {
    return { workoutSession: null };
  }

  const previous = await findPreviousWorkoutSessionRow(auth, current, current.completedAt);
  return { workoutSession: previous === undefined ? null : loadWorkoutSession(auth, previous) };
}

type SessionExercisePlace = {
  readonly workoutSessionId: string;
  readonly exerciseId: string;
  readonly position: number;
  readonly now: string;
};

/** Упражнение тренировки с подходами, их значениями и целями. Вызывается внутри транзакции записи тренировки. */
function insertSessionExercise(
  { trainerId }: AuthContext,
  { workoutSessionId, exerciseId, position, now }: SessionExercisePlace,
  sets: readonly ResolvedSet[]
): void {
  const db = getDb();
  const sessionExerciseId = randomUUID();
  db.insert(sessionExercises)
    .values({
      id: sessionExerciseId,
      trainerId,
      workoutSessionId,
      exerciseId,
      position,
      createdAt: now,
      updatedAt: now
    })
    .run();

  for (const [setPosition, { id, status, planned, values, targetValues }] of sets.entries()) {
    db.insert(sessionSets)
      .values({
        id,
        trainerId,
        sessionExerciseId,
        position: setPosition,
        status,
        planned,
        createdAt: now,
        updatedAt: now
      })
      .run();
    insertSessionSetValues(trainerId, id, { values, targetValues });
  }
}

function readSourcePlan(
  auth: AuthContext,
  clientId: string,
  { plannedWorkoutId }: ValidatedCreateWorkoutSessionInput
): PlannedWorkout | undefined {
  return plannedWorkoutId === undefined ? undefined : getPlanById(auth, clientId, plannedWorkoutId)?.plan;
}

/** Тренировка с подходами плана: неотмеченные, значения и цель — как в плане. Без плана или тега — `false`. */
function insertWorkoutSession(
  auth: AuthContext,
  clientId: string,
  id: string,
  input: ValidatedCreateWorkoutSessionInput
): boolean {
  const { trainerId } = auth;
  const plan = readSourcePlan(auth, clientId, input);
  const inputSplitTag = plan?.splitTag ?? input.splitTag;
  if (inputSplitTag === undefined) {
    return false;
  }

  const db = getDb();
  const now = new Date().toISOString();
  const splitTag = ensureSplitTag(trainerId, clientId, inputSplitTag, now);
  db.insert(workoutSessions)
    .values({
      id,
      trainerId,
      clientId,
      plannedWorkoutId: plan?.id ?? null,
      splitTag,
      status: 'in_progress',
      startedAt: now,
      completedAt: null,
      createdAt: now,
      updatedAt: now
    })
    .run();

  for (const [exercisePosition, exercise] of (plan?.exercises ?? []).entries()) {
    insertSessionExercise(
      auth,
      { workoutSessionId: id, exerciseId: exercise.exerciseId, position: exercisePosition, now },
      exercise.sets.map(({ values }) => ({
        id: randomUUID(),
        status: 'pending',
        planned: 1,
        values,
        targetValues: values
      }))
    );
  }

  return true;
}

export async function createWorkoutSession(
  auth: AuthContext,
  clientId: string,
  input: ValidatedCreateWorkoutSessionInput
): Promise<WorkoutSessionResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const plan = readSourcePlan(auth, clientId, input);
  if (input.plannedWorkoutId !== undefined && plan === undefined) {
    return undefined;
  }

  if (plan === undefined && input.splitTag === undefined) {
    throw new WorkoutSessionInputError('Укажите план тренировки или тег типа дня');
  }

  const activeRow = await getWorkoutSessionRowByStatus(auth, clientId, 'in_progress');
  if (activeRow !== undefined) {
    throw new WorkoutSessionAlreadyInProgressError();
  }

  const id = randomUUID();
  let created: boolean;
  try {
    // План читается заново внутри транзакции: меры его упражнений не должны смениться до записи подходов.
    created = getSqlite()
      .transaction(() => insertWorkoutSession(auth, clientId, id, input))
      .immediate();
  } catch (error) {
    if (isActiveSessionUniqueError(error)) {
      throw new WorkoutSessionAlreadyInProgressError();
    }

    throw error;
  }

  // План удалён, пока запрос ждал блокировку.
  if (!created) {
    return undefined;
  }

  const row = await getWorkoutSessionRow(auth, clientId, id);
  if (row === undefined) {
    throw new Error('Failed to create workout session');
  }

  return { workoutSession: loadWorkoutSession(auth, row) };
}

function readStoredSets(auth: AuthContext, sessionId: string): ReadonlyMap<string, StoredSet> {
  const rows = getDb()
    .select({
      id: sessionSets.id,
      sessionExerciseId: sessionExercises.id,
      exerciseId: sessionExercises.exerciseId,
      status: sessionSets.status,
      planned: sessionSets.planned
    })
    .from(sessionSets)
    .innerJoin(
      sessionExercises,
      and(eq(sessionExercises.id, sessionSets.sessionExerciseId), eq(sessionExercises.trainerId, auth.trainerId))
    )
    .where(and(eq(sessionSets.trainerId, auth.trainerId), eq(sessionExercises.workoutSessionId, sessionId)))
    .all();
  const valuesBySet = readSessionSetValues(auth.trainerId, [
    ...new Set(rows.map(({ sessionExerciseId }) => sessionExerciseId))
  ]);

  return new Map(
    rows.map(({ id, exerciseId, status, planned }) => {
      const { values, targetValues } = valuesBySet.get(id) ?? { values: [], targetValues: [] };
      return [id, { exerciseId, status, planned, values, targetValues }];
    })
  );
}

/**
 * Подходы для записи: значения — по мерам упражнения, цель — из сохранённого подхода с тем же `id`. Отклоняет `id` чужой,
 * повторный или другого упражнения, значения не по мерам и незаполненный выполненный подход.
 */
function resolveSets(
  auth: AuthContext,
  input: ValidatedUpdateWorkoutSessionInput,
  storedSets: ReadonlyMap<string, StoredSet>
): ResolvedSet[][] {
  const { trainerId } = auth;
  const usedIds = new Set<string>();
  const measuresByExercise = readExerciseMeasures(trainerId);

  return input.exercises.map(({ exerciseId, sets }) => {
    const measures = measuresByExercise.get(exerciseId) ?? defaultMeasures;
    return sets.map(set => {
      const stored = set.id === undefined ? undefined : storedSets.get(set.id);
      if (set.id !== undefined) {
        if (stored === undefined || usedIds.has(set.id) || stored.exerciseId !== exerciseId) {
          throw new WorkoutSessionInputError(INVALID_SET);
        }

        usedIds.add(set.id);
      }

      const status = set.status ?? 'done';
      const planned = stored?.planned ?? 0;
      if (status !== 'done' && planned === 0) {
        throw new WorkoutSessionInputError(UNPLANNED_SET_STATUS);
      }

      const values = resolveSetValues(trainerId, { exerciseId, measures }, set.values);
      if (status === 'done') {
        assertDoneSetFilled(trainerId, exerciseId, values, stored?.status === 'done' ? stored.values : undefined);
      }

      return { id: set.id ?? randomUUID(), status, planned, values, targetValues: stored?.targetValues ?? [] };
    });
  });
}

export async function updateWorkoutSession(
  auth: AuthContext,
  clientId: string,
  sessionId: string,
  input: ValidatedUpdateWorkoutSessionInput
): Promise<WorkoutSessionResponse | undefined> {
  const existingRow = await getWorkoutSessionRow(auth, clientId, sessionId);
  if (existingRow === undefined) {
    return undefined;
  }

  if (existingRow.status === 'completed') {
    throw new WorkoutSessionCompletedError();
  }

  await assertExercisesAvailable(auth, sessionId, input.exercises);
  const db = getDb();
  const now = new Date().toISOString();

  // Блокировка записи — сразу: транзакция начинается с чтения тренировки, её подходов и мер упражнений.
  getSqlite()
    .transaction(() => {
      const currentRow = db
        .select()
        .from(workoutSessions)
        .where(
          and(
            eq(workoutSessions.id, sessionId),
            eq(workoutSessions.clientId, clientId),
            eq(workoutSessions.trainerId, auth.trainerId)
          )
        )
        .get();
      if (currentRow === undefined) {
        throw new Error('Failed to update workout session');
      }

      if (currentRow.status === 'completed') {
        throw new WorkoutSessionCompletedError();
      }

      const resolvedSets = resolveSets(auth, input, readStoredSets(auth, sessionId));

      db.delete(sessionExercises)
        .where(and(eq(sessionExercises.trainerId, auth.trainerId), eq(sessionExercises.workoutSessionId, sessionId)))
        .run();

      for (const [position, { exerciseId }] of input.exercises.entries()) {
        insertSessionExercise(
          auth,
          { workoutSessionId: sessionId, exerciseId, position, now },
          resolvedSets[position] ?? []
        );
      }

      db.update(workoutSessions)
        .set({ updatedAt: now })
        .where(
          and(
            eq(workoutSessions.id, sessionId),
            eq(workoutSessions.clientId, clientId),
            eq(workoutSessions.trainerId, auth.trainerId)
          )
        )
        .run();
    })
    .immediate();

  const updatedRow = await getWorkoutSessionRow(auth, clientId, sessionId);
  if (updatedRow === undefined) {
    return undefined;
  }

  return { workoutSession: loadWorkoutSession(auth, updatedRow) };
}

/** Упражнения, которые убирает завершение, и число убранных перед каждым оставшимся вхождением. */
type UnmarkedExercises = {
  readonly removedIds: readonly string[];
  readonly removedBeforeById: ReadonlyMap<string, number>;
};

/** Неотмеченные упражнения тренировки. Читать до удаления подходов: после него их не отличить от пропущенных. */
function readUnmarkedExercises(auth: AuthContext, sessionId: string): UnmarkedExercises {
  const rows = getDb()
    .select({ id: sessionExercises.id, exerciseId: sessionExercises.exerciseId, status: sessionSets.status })
    .from(sessionExercises)
    .leftJoin(
      sessionSets,
      and(eq(sessionSets.sessionExerciseId, sessionExercises.id), eq(sessionSets.trainerId, auth.trainerId))
    )
    .where(and(eq(sessionExercises.trainerId, auth.trainerId), eq(sessionExercises.workoutSessionId, sessionId)))
    .orderBy(asc(sessionExercises.position))
    .all();

  const occurrences = new Map<
    string,
    { readonly exerciseId: string; readonly sets: Pick<SessionSetRow, 'status'>[] }
  >();
  for (const { id, exerciseId, status } of rows) {
    const occurrence = occurrences.get(id) ?? { exerciseId, sets: [] };
    if (status !== null) {
      occurrence.sets.push({ status });
    }

    occurrences.set(id, occurrence);
  }

  const removedIds: string[] = [];
  const removedBeforeById = new Map<string, number>();
  const removedCounts = new Map<string, number>();
  for (const [id, { exerciseId, sets }] of occurrences) {
    const removedCount = removedCounts.get(exerciseId) ?? 0;
    if (isUnmarkedExercise(sets)) {
      removedIds.push(id);
      removedCounts.set(exerciseId, removedCount + 1);
    } else if (removedCount > 0) {
      removedBeforeById.set(id, removedCount);
    }
  }

  return { removedIds, removedBeforeById };
}

function removeUnmarkedExercises(auth: AuthContext, { removedIds, removedBeforeById }: UnmarkedExercises): void {
  const db = getDb();
  if (removedIds.length > 0) {
    db.delete(sessionExercises)
      .where(and(eq(sessionExercises.trainerId, auth.trainerId), inArray(sessionExercises.id, [...removedIds])))
      .run();
  }

  for (const [id, removedBefore] of removedBeforeById) {
    db.update(sessionExercises)
      .set({ removedBefore })
      .where(and(eq(sessionExercises.trainerId, auth.trainerId), eq(sessionExercises.id, id)))
      .run();
  }
}

export async function completeWorkoutSession(
  auth: AuthContext,
  clientId: string,
  sessionId: string,
  unmarkedSets: UnmarkedSetsChoice
): Promise<WorkoutSessionResponse | undefined> {
  const existingRow = await getWorkoutSessionRow(auth, clientId, sessionId);
  if (existingRow === undefined) {
    return undefined;
  }

  if (existingRow.status === 'in_progress') {
    const db = getDb();
    const now = new Date().toISOString();
    getSqlite().transaction(() => {
      const result = db
        .update(workoutSessions)
        .set({ status: 'completed', completedAt: now, updatedAt: now })
        .where(
          and(
            eq(workoutSessions.id, sessionId),
            eq(workoutSessions.clientId, clientId),
            eq(workoutSessions.trainerId, auth.trainerId),
            eq(workoutSessions.status, 'in_progress')
          )
        )
        .run();
      // Факт завершённой тренировки — только выполненные подходы. Повторное завершение ничего не удаляет.
      if (result.changes === 0) {
        return;
      }

      const unmarkedExercises = unmarkedSets === 'delete' ? readUnmarkedExercises(auth, sessionId) : undefined;
      const sessionExerciseIds = db
        .select({ id: sessionExercises.id })
        .from(sessionExercises)
        .where(and(eq(sessionExercises.trainerId, auth.trainerId), eq(sessionExercises.workoutSessionId, sessionId)));
      db.delete(sessionSets)
        .where(
          and(
            eq(sessionSets.trainerId, auth.trainerId),
            inArray(sessionSets.sessionExerciseId, sessionExerciseIds),
            ne(sessionSets.status, 'done')
          )
        )
        .run();
      if (unmarkedExercises !== undefined) {
        removeUnmarkedExercises(auth, unmarkedExercises);
      }
    })();
  }

  const completedRow = await getWorkoutSessionRow(auth, clientId, sessionId);
  if (completedRow === undefined) {
    return undefined;
  }

  return { workoutSession: loadWorkoutSession(auth, completedRow) };
}

export async function cancelWorkoutSession(
  auth: AuthContext,
  clientId: string,
  sessionId: string
): Promise<true | undefined> {
  // Условие на статус в самом DELETE: тренировка, завершённая параллельным запросом, не удалится.
  const result = getDb()
    .delete(workoutSessions)
    .where(
      and(
        eq(workoutSessions.id, sessionId),
        eq(workoutSessions.clientId, clientId),
        eq(workoutSessions.trainerId, auth.trainerId),
        eq(workoutSessions.status, 'in_progress')
      )
    )
    .run();
  if (result.changes > 0) {
    return true;
  }

  if ((await getWorkoutSessionRow(auth, clientId, sessionId)) === undefined) {
    return undefined;
  }

  throw new WorkoutSessionCompletedError();
}
