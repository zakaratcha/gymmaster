import { isArray } from '../../services/util/typeGuards/isArray.ts';
import {
  type CreateWorkoutSessionRequest,
  UNMARKED_SETS_CHOICES,
  type UnmarkedSetsChoice,
  type UpdateWorkoutSessionRequest,
  WORKOUT_SESSION_SET_STATUSES,
  type WorkoutSessionExerciseInput,
  type WorkoutSessionSetInput,
  type WorkoutSessionSetStatus
} from '../../services/workoutSessions/workoutSessions.models.ts';

export type ValidatedCreateWorkoutSessionInput = CreateWorkoutSessionRequest;
export type ValidatedUpdateWorkoutSessionInput = UpdateWorkoutSessionRequest;

type ValidationResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

function readRecordField(record: object, key: string): unknown {
  if (!Object.hasOwn(record, key)) {
    return undefined;
  }

  return Reflect.get(record, key);
}

function parseRequiredString(value: unknown, fieldName: string): ValidationResult<string> {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return { ok: false, error: `Поле ${fieldName} обязательно` };
  }

  return { ok: true, value: value.trim() };
}

function parseOptionalString(value: unknown, fieldName: string): ValidationResult<string | undefined> {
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

function parseSet(value: unknown): ValidationResult<WorkoutSessionSetInput> {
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

  const reps = readRecordField(value, 'reps');
  if (typeof reps !== 'number' || !Number.isInteger(reps) || reps <= 0) {
    return { ok: false, error: 'Поле reps должно быть положительным целым числом' };
  }

  const weightKg = readRecordField(value, 'weightKg');
  if (typeof weightKg !== 'number' || !Number.isFinite(weightKg) || weightKg < 0) {
    return { ok: false, error: 'Поле weightKg должно быть неотрицательным числом' };
  }

  return {
    ok: true,
    value: {
      ...(id.value === undefined ? {} : { id: id.value }),
      reps,
      weightKg,
      ...(status === undefined ? {} : { status })
    }
  };
}

function parseExercise(value: unknown): ValidationResult<WorkoutSessionExerciseInput> {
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

  const sets: WorkoutSessionSetInput[] = [];
  for (const setValue of setsValue) {
    const set = parseSet(setValue);
    if (!set.ok) {
      return set;
    }

    sets.push(set.value);
  }

  return { ok: true, value: { exerciseId: exerciseId.value, sets } };
}

function parseExercises(value: unknown): ValidationResult<readonly WorkoutSessionExerciseInput[]> {
  if (!isArray(value)) {
    return { ok: false, error: 'Поле exercises должно быть массивом' };
  }

  const exercises: WorkoutSessionExerciseInput[] = [];
  for (const exerciseValue of value) {
    const exercise = parseExercise(exerciseValue);
    if (!exercise.ok) {
      return exercise;
    }

    exercises.push(exercise.value);
  }

  return { ok: true, value: exercises };
}

export function validateCreateWorkoutSessionInput(body: unknown): ValidationResult<ValidatedCreateWorkoutSessionInput> {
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

export function validateUpdateWorkoutSessionInput(body: unknown): ValidationResult<ValidatedUpdateWorkoutSessionInput> {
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
export function validateCompleteWorkoutSessionInput(body: unknown): ValidationResult<UnmarkedSetsChoice> {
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
