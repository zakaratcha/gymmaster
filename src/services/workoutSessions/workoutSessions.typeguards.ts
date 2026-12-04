import { isArray } from '../util/typeGuards/isArray.ts';
import type { DraftExercise, DraftSet, WorkoutFactBackup } from './workoutFact.models.ts';
import type { WorkoutRest } from './workoutRest.models.ts';
import {
  WORKOUT_SESSION_SET_STATUSES,
  type WorkoutFocus,
  type WorkoutSessionSetTarget
} from './workoutSessions.models.ts';

export function isWorkoutFocus(value: unknown): value is WorkoutFocus {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const position: unknown = Reflect.get(value, 'position');
  const exerciseId: unknown = Reflect.get(value, 'exerciseId');
  return typeof position === 'number' && Number.isInteger(position) && position >= 0 && typeof exerciseId === 'string';
}

const SET_STATUSES: ReadonlySet<unknown> = new Set(WORKOUT_SESSION_SET_STATUSES);

function isSetTarget(value: unknown): value is WorkoutSessionSetTarget | null {
  if (value === null) {
    return true;
  }
  if (typeof value !== 'object') {
    return false;
  }

  return typeof Reflect.get(value, 'reps') === 'number' && typeof Reflect.get(value, 'weightKg') === 'number';
}

function isDraftSet(value: unknown): value is DraftSet {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const id: unknown = Reflect.get(value, 'id');
  const status: unknown = Reflect.get(value, 'status');
  return (
    typeof Reflect.get(value, 'key') === 'string' &&
    (id === undefined || typeof id === 'string') &&
    typeof Reflect.get(value, 'reps') === 'string' &&
    typeof Reflect.get(value, 'weightKg') === 'string' &&
    SET_STATUSES.has(status) &&
    isSetTarget(Reflect.get(value, 'target'))
  );
}

function isDraftExercise(value: unknown): value is DraftExercise {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const sets: unknown = Reflect.get(value, 'sets');
  return (
    typeof Reflect.get(value, 'exerciseId') === 'string' &&
    typeof Reflect.get(value, 'exerciseName') === 'string' &&
    isArray(sets) &&
    sets.every(set => isDraftSet(set))
  );
}

export function isWorkoutFactBackup(value: unknown): value is WorkoutFactBackup {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const drafts: unknown = Reflect.get(value, 'drafts');
  return isArray(drafts) && drafts.every(draft => isDraftExercise(draft));
}

export function isWorkoutRest(value: unknown): value is WorkoutRest {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const endsAt: unknown = Reflect.get(value, 'endsAt');
  return typeof endsAt === 'number' && Number.isFinite(endsAt);
}
