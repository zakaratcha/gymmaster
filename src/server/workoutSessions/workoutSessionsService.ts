import { randomUUID } from 'node:crypto';
import { and, asc, count, countDistinct, desc, eq, inArray, lt, ne, sql } from 'drizzle-orm';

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
  WorkoutSessionSetStatus,
  WorkoutSessionSetTarget
} from '../../services/workoutSessions/workoutSessions.models.ts';
import { isUnmarkedExercise } from '../../services/workoutSessions/workoutSets.utils.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { getDb, getSqlite } from '../db/client.ts';
import type { SessionExerciseRow, SessionSetRow, WorkoutSessionRow } from '../db/schema.ts';
import { clients, exercises, sessionExercises, sessionSets, workoutSessions } from '../db/schema.ts';
import { getPlanById } from '../plans/plansService.ts';
import { ensureSplitTag } from '../splitTags/splitTagsService.ts';
import {
  type ValidatedCreateWorkoutSessionInput,
  type ValidatedUpdateWorkoutSessionInput
} from './workoutSessionsMapper.ts';

export class WorkoutSessionInputError extends Error {}

const INVALID_SET = 'Некорректный подход';
const UNPLANNED_SET_STATUS = 'Отметить или пропустить можно только запланированный подход';

/** Подход тренировки до сохранения факта: его цель и упражнение справочника. */
type StoredSet = {
  readonly exerciseId: string;
  readonly target: WorkoutSessionSetTarget | null;
};

type ResolvedSet = {
  readonly id: string;
  readonly reps: number;
  readonly weightKg: number;
  readonly status: WorkoutSessionSetStatus;
  readonly target: WorkoutSessionSetTarget | null;
};

function toSetTarget(targetReps: number | null, targetWeightKg: number | null): WorkoutSessionSetTarget | null {
  return targetReps === null || targetWeightKg === null ? null : { reps: targetReps, weightKg: targetWeightKg };
}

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
  sessionExerciseRows: readonly SessionExerciseRow[],
  sessionSetRows: readonly SessionSetRow[],
  exerciseNames: ReadonlyMap<string, string>,
  plan: PlannedWorkout | null
): WorkoutSession {
  const setsByExercise = new Map<string, WorkoutSessionSet[]>();
  for (const setRow of sessionSetRows) {
    const sets = setsByExercise.get(setRow.sessionExerciseId) ?? [];
    sets.push({
      id: setRow.id,
      reps: setRow.reps,
      weightKg: setRow.weightKg,
      status: setRow.status,
      target: toSetTarget(setRow.targetReps, setRow.targetWeightKg)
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

async function loadPlan(
  auth: AuthContext,
  clientId: string,
  plannedWorkoutId: string
): Promise<PlannedWorkout | undefined> {
  const response = await getPlanById(auth, clientId, plannedWorkoutId);

  return response?.plan;
}

async function loadWorkoutSession(auth: AuthContext, row: WorkoutSessionRow): Promise<WorkoutSession> {
  const db = getDb();
  const sessionExerciseRows = await db
    .select()
    .from(sessionExercises)
    .where(and(eq(sessionExercises.trainerId, auth.trainerId), eq(sessionExercises.workoutSessionId, row.id)))
    .orderBy(asc(sessionExercises.position));

  const sessionExerciseIds = sessionExerciseRows.map(sessionExerciseRow => sessionExerciseRow.id);
  const sessionSetRows =
    sessionExerciseIds.length === 0
      ? []
      : await db
          .select()
          .from(sessionSets)
          .where(
            and(eq(sessionSets.trainerId, auth.trainerId), inArray(sessionSets.sessionExerciseId, sessionExerciseIds))
          )
          .orderBy(asc(sessionSets.position));

  const exerciseIds = [...new Set(sessionExerciseRows.map(sessionExerciseRow => sessionExerciseRow.exerciseId))];
  const exerciseRows =
    exerciseIds.length === 0
      ? []
      : await db
          .select()
          .from(exercises)
          .where(and(eq(exercises.trainerId, auth.trainerId), inArray(exercises.id, exerciseIds)));
  const exerciseNames = new Map(exerciseRows.map(row => [row.id, row.name]));

  const plan =
    row.plannedWorkoutId === null ? null : ((await loadPlan(auth, row.clientId, row.plannedWorkoutId)) ?? null);

  return toPublicWorkoutSession(row, sessionExerciseRows, sessionSetRows, exerciseNames, plan);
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
  return { workoutSession: row === undefined ? null : await loadWorkoutSession(auth, row) };
}

export async function getLatestCompletedWorkoutSession(
  auth: AuthContext,
  clientId: string
): Promise<WorkoutSessionLatestCompletedResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const row = await getWorkoutSessionRowByStatus(auth, clientId, 'completed');
  return { workoutSession: row === undefined ? null : await loadWorkoutSession(auth, row) };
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
      volumeKg: sql<number>`coalesce(sum(${sessionSets.reps} * ${sessionSets.weightKg}), 0)`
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

  return { workoutSession: await loadWorkoutSession(auth, row) };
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
  return { workoutSession: previous === undefined ? null : await loadWorkoutSession(auth, previous) };
}

export async function createWorkoutSession(
  auth: AuthContext,
  clientId: string,
  input: ValidatedCreateWorkoutSessionInput
): Promise<WorkoutSessionResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const plan =
    input.plannedWorkoutId === undefined ? undefined : await loadPlan(auth, clientId, input.plannedWorkoutId);
  if (input.plannedWorkoutId !== undefined && plan === undefined) {
    return undefined;
  }

  const inputSplitTag = plan?.splitTag ?? input.splitTag;
  if (inputSplitTag === undefined) {
    throw new WorkoutSessionInputError('Укажите план тренировки или тег типа дня');
  }

  const activeRow = await getWorkoutSessionRowByStatus(auth, clientId, 'in_progress');
  if (activeRow !== undefined) {
    throw new WorkoutSessionAlreadyInProgressError();
  }

  const db = getDb();
  const id = randomUUID();
  const now = new Date().toISOString();

  try {
    getSqlite().transaction(() => {
      const splitTag = ensureSplitTag(auth.trainerId, clientId, inputSplitTag, now);
      db.insert(workoutSessions)
        .values({
          id,
          trainerId: auth.trainerId,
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

      (plan?.exercises ?? []).forEach((exercise, exercisePosition) => {
        const sessionExerciseId = randomUUID();
        db.insert(sessionExercises)
          .values({
            id: sessionExerciseId,
            trainerId: auth.trainerId,
            workoutSessionId: id,
            exerciseId: exercise.exerciseId,
            position: exercisePosition,
            createdAt: now,
            updatedAt: now
          })
          .run();

        exercise.sets.forEach((set, setPosition) => {
          db.insert(sessionSets)
            .values({
              id: randomUUID(),
              trainerId: auth.trainerId,
              sessionExerciseId,
              position: setPosition,
              reps: set.reps,
              weightKg: set.weightKg,
              status: 'pending',
              targetReps: set.reps,
              targetWeightKg: set.weightKg,
              createdAt: now,
              updatedAt: now
            })
            .run();
        });
      });
    })();
  } catch (error) {
    if (isActiveSessionUniqueError(error)) {
      throw new WorkoutSessionAlreadyInProgressError();
    }

    throw error;
  }

  const row = await getWorkoutSessionRow(auth, clientId, id);
  if (row === undefined) {
    throw new Error('Failed to create workout session');
  }

  return { workoutSession: await loadWorkoutSession(auth, row) };
}

function readStoredSets(auth: AuthContext, sessionId: string): ReadonlyMap<string, StoredSet> {
  const rows = getDb()
    .select({
      id: sessionSets.id,
      exerciseId: sessionExercises.exerciseId,
      targetReps: sessionSets.targetReps,
      targetWeightKg: sessionSets.targetWeightKg
    })
    .from(sessionSets)
    .innerJoin(
      sessionExercises,
      and(eq(sessionExercises.id, sessionSets.sessionExerciseId), eq(sessionExercises.trainerId, auth.trainerId))
    )
    .where(and(eq(sessionSets.trainerId, auth.trainerId), eq(sessionExercises.workoutSessionId, sessionId)))
    .all();

  return new Map(
    rows.map(row => [row.id, { exerciseId: row.exerciseId, target: toSetTarget(row.targetReps, row.targetWeightKg) }])
  );
}

/** Цель подхода — по `id` из сохранённых подходов тренировки; `id` чужой, повторный или другого упражнения отклоняется. */
function resolveSets(
  input: ValidatedUpdateWorkoutSessionInput,
  storedSets: ReadonlyMap<string, StoredSet>
): ResolvedSet[][] {
  const usedIds = new Set<string>();

  return input.exercises.map(exercise =>
    exercise.sets.map(set => {
      let target: WorkoutSessionSetTarget | null = null;
      if (set.id !== undefined) {
        const stored = storedSets.get(set.id);
        if (stored === undefined || usedIds.has(set.id) || stored.exerciseId !== exercise.exerciseId) {
          throw new WorkoutSessionInputError(INVALID_SET);
        }

        usedIds.add(set.id);
        target = stored.target;
      }

      const status = set.status ?? 'done';
      if (status !== 'done' && target === null) {
        throw new WorkoutSessionInputError(UNPLANNED_SET_STATUS);
      }

      return { id: set.id ?? randomUUID(), reps: set.reps, weightKg: set.weightKg, status, target };
    })
  );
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

  getSqlite().transaction(() => {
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

    const resolvedSets = resolveSets(input, readStoredSets(auth, sessionId));

    db.delete(sessionExercises)
      .where(and(eq(sessionExercises.trainerId, auth.trainerId), eq(sessionExercises.workoutSessionId, sessionId)))
      .run();

    input.exercises.forEach((exercise, exercisePosition) => {
      const sessionExerciseId = randomUUID();
      db.insert(sessionExercises)
        .values({
          id: sessionExerciseId,
          trainerId: auth.trainerId,
          workoutSessionId: sessionId,
          exerciseId: exercise.exerciseId,
          position: exercisePosition,
          createdAt: now,
          updatedAt: now
        })
        .run();

      (resolvedSets[exercisePosition] ?? []).forEach((set, setPosition) => {
        db.insert(sessionSets)
          .values({
            id: set.id,
            trainerId: auth.trainerId,
            sessionExerciseId,
            position: setPosition,
            reps: set.reps,
            weightKg: set.weightKg,
            status: set.status,
            targetReps: set.target?.reps ?? null,
            targetWeightKg: set.target?.weightKg ?? null,
            createdAt: now,
            updatedAt: now
          })
          .run();
      });
    });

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
  })();

  const updatedRow = await getWorkoutSessionRow(auth, clientId, sessionId);
  if (updatedRow === undefined) {
    return undefined;
  }

  return { workoutSession: await loadWorkoutSession(auth, updatedRow) };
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

  return { workoutSession: await loadWorkoutSession(auth, completedRow) };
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
