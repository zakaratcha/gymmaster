import { defaultMeasures, type Measure } from '../../services/exercises/exerciseMeasures.models.ts';
import type { PlannedWorkout } from '../../services/plans/plans.models.ts';
import { isArray } from '../../services/util/typeGuards/isArray.ts';
import {
  type CreateWorkoutSessionRequest,
  UNMARKED_SETS_CHOICES,
  type UnmarkedSetsChoice,
  WORKOUT_SESSION_SET_STATUSES,
  type WorkoutSession,
  type WorkoutSessionExercise,
  type WorkoutSessionSet,
  type WorkoutSessionSetStatus
} from '../../services/workoutSessions/workoutSessions.models.ts';
import type { ValidatorResult } from '../common/validatorSchema.ts';
import type { SessionExerciseRow, SessionSetRow, WorkoutSessionRow } from '../db/schema.ts';
import { parseSetValues, type RawSetValue, type SessionSetValues } from '../setValues/setValues.mapper.ts';

export type ValidatedCreateWorkoutSessionInput = CreateWorkoutSessionRequest;

export type ValidatedWorkoutSessionSetInput = {
  readonly id?: string;
  readonly values: readonly RawSetValue[];
  readonly status?: WorkoutSessionSetStatus;
};

export type ValidatedWorkoutSessionExerciseInput = {
  readonly exerciseId: string;
  readonly sets: readonly ValidatedWorkoutSessionSetInput[];
};

export type ValidatedUpdateWorkoutSessionInput = {
  readonly exercises: readonly ValidatedWorkoutSessionExerciseInput[];
};

function readRecordField(record: object, key: string): unknown {
  if (!Object.hasOwn(record, key)) {
    return undefined;
  }

  return Reflect.get(record, key);
}

function parseRequiredString(value: unknown, fieldName: string): ValidatorResult<string> {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return { ok: false, error: `Поле ${fieldName} обязательно` };
  }

  return { ok: true, value: value.trim() };
}

function parseOptionalString(value: unknown, fieldName: string): ValidatorResult<string | undefined> {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== 'string' || value.trim().length === 0) {
    return { ok: false, error: `Поле ${fieldName} должно быть непустой строкой` };
  }

  return { ok: true, value: value.trim() };
}

const INVALID_SET = 'Некорректный подход';

const SET_STATUSES: ReadonlySet<unknown> = new Set(WORKOUT_SESSION_SET_STATUSES);

function isSetStatus(value: unknown): value is WorkoutSessionSetStatus {
  return SET_STATUSES.has(value);
}

const UNMARKED_SETS: ReadonlySet<unknown> = new Set(UNMARKED_SETS_CHOICES);

function isUnmarkedSetsChoice(value: unknown): value is UnmarkedSetsChoice {
  return UNMARKED_SETS.has(value);
}

function parseSet(value: unknown): ValidatorResult<ValidatedWorkoutSessionSetInput> {
  if (typeof value !== 'object' || value === null || isArray(value)) {
    return { ok: false, error: INVALID_SET };
  }

  const id = parseOptionalString(readRecordField(value, 'id'), 'id');
  if (!id.ok) {
    return { ok: false, error: INVALID_SET };
  }

  const status = readRecordField(value, 'status');
  if (status !== undefined && !isSetStatus(status)) {
    return { ok: false, error: 'Некорректное состояние подхода' };
  }

  const values = parseSetValues(readRecordField(value, 'values'));
  if (!values.ok) {
    return values;
  }

  return {
    ok: true,
    value: {
      ...(id.value === undefined ? {} : { id: id.value }),
      values: values.value,
      ...(status === undefined ? {} : { status })
    }
  };
}

function parseExercise(value: unknown): ValidatorResult<ValidatedWorkoutSessionExerciseInput> {
  if (typeof value !== 'object' || value === null || isArray(value)) {
    return { ok: false, error: 'Некорректное упражнение' };
  }

  const exerciseId = parseRequiredString(readRecordField(value, 'exerciseId'), 'exerciseId');
  if (!exerciseId.ok) {
    return exerciseId;
  }

  const setsValue = readRecordField(value, 'sets');
  if (!isArray(setsValue)) {
    return { ok: false, error: 'Поле sets должно быть массивом' };
  }

  const sets: ValidatedWorkoutSessionSetInput[] = [];
  for (const setValue of setsValue) {
    const set = parseSet(setValue);
    if (!set.ok) {
      return set;
    }

    sets.push(set.value);
  }

  return { ok: true, value: { exerciseId: exerciseId.value, sets } };
}

function parseExercises(value: unknown): ValidatorResult<readonly ValidatedWorkoutSessionExerciseInput[]> {
  if (!isArray(value)) {
    return { ok: false, error: 'Поле exercises должно быть массивом' };
  }

  const exercises: ValidatedWorkoutSessionExerciseInput[] = [];
  for (const exerciseValue of value) {
    const exercise = parseExercise(exerciseValue);
    if (!exercise.ok) {
      return exercise;
    }

    exercises.push(exercise.value);
  }

  return { ok: true, value: exercises };
}

export function validateCreateWorkoutSessionInput(body: unknown): ValidatorResult<ValidatedCreateWorkoutSessionInput> {
  if (typeof body !== 'object' || body === null || isArray(body)) {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const plannedWorkoutId = parseOptionalString(readRecordField(body, 'plannedWorkoutId'), 'plannedWorkoutId');
  if (!plannedWorkoutId.ok) {
    return plannedWorkoutId;
  }

  const splitTag = parseOptionalString(readRecordField(body, 'splitTag'), 'splitTag');
  if (!splitTag.ok) {
    return splitTag;
  }

  if (plannedWorkoutId.value !== undefined && splitTag.value !== undefined) {
    return { ok: false, error: 'Укажите либо план тренировки, либо тег типа дня' };
  }

  if (plannedWorkoutId.value !== undefined) {
    return { ok: true, value: { plannedWorkoutId: plannedWorkoutId.value } };
  }

  if (splitTag.value === undefined) {
    return { ok: false, error: 'Укажите план тренировки или тег типа дня' };
  }

  return { ok: true, value: { splitTag: splitTag.value } };
}

export function validateUpdateWorkoutSessionInput(body: unknown): ValidatorResult<ValidatedUpdateWorkoutSessionInput> {
  if (typeof body !== 'object' || body === null || isArray(body)) {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const exercises = parseExercises(readRecordField(body, 'exercises'));
  if (!exercises.ok) {
    return exercises;
  }

  return { ok: true, value: { exercises: exercises.value } };
}

/** Выбор для неотмеченных подходов; запрос без тела или без поля работает как `keep`. */
export function validateCompleteWorkoutSessionInput(body: unknown): ValidatorResult<UnmarkedSetsChoice> {
  if (body === undefined) {
    return { ok: true, value: 'keep' };
  }

  if (typeof body !== 'object' || body === null || isArray(body)) {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const unmarkedSets = readRecordField(body, 'unmarkedSets');
  if (unmarkedSets === undefined) {
    return { ok: true, value: 'keep' };
  }

  if (!isUnmarkedSetsChoice(unmarkedSets)) {
    return { ok: false, error: 'Некорректный выбор для неотмеченных подходов' };
  }

  return { ok: true, value: unmarkedSets };
}

/** Тег фильтра списка завершённых: нет параметра — `undefined`, пустой тег — без фильтра, повторённый — отказ. */
export function validateSplitTagFilterQuery(value: unknown): ValidatorResult<string | undefined> {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== 'string') {
    return { ok: false, error: 'Некорректный тег' };
  }

  return { ok: true, value };
}

/** Подход тренировки до сохранения факта: упражнение справочника, состояние, значения и цель. */
export type StoredSet = SessionSetValues & {
  readonly exerciseId: string;
  readonly status: WorkoutSessionSetStatus;
  readonly planned: number;
};

export type ResolvedSet = SessionSetValues & {
  readonly id: string;
  readonly status: WorkoutSessionSetStatus;
  /** 1 — у подхода есть цель плана. */
  readonly planned: number;
};

export type SessionContentRows = {
  readonly sessionExerciseRows: readonly SessionExerciseRow[];
  readonly sessionSetRows: readonly SessionSetRow[];
  /** Значения подходов и целей по `id` подхода. */
  readonly valuesBySet: ReadonlyMap<string, SessionSetValues>;
};

export type SessionExercisePlace = {
  readonly workoutSessionId: string;
  readonly exerciseId: string;
  readonly position: number;
  readonly now: string;
};

/** Упражнения, которые убирает завершение, и число убранных перед каждым оставшимся вхождением. */
export type UnmarkedExercises = {
  readonly removedIds: readonly string[];
  readonly removedBeforeById: ReadonlyMap<string, number>;
};

export function toPublicWorkoutSession(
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

export function isActiveSessionUniqueError(error: unknown): boolean {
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
