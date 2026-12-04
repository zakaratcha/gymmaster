import type { PlannedExercise } from '../plans/plans.models.ts';
import {
  WORKOUT_REST_DEFAULT_SECONDS,
  type WorkoutRest,
  type WorkoutRestDuration,
  type WorkoutRestPhase
} from './workoutRest.models.ts';
import type { WorkoutSetMark } from './workoutSessions.models.ts';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

/** Длительность отдыха текущего упражнения: из плана, иначе по умолчанию. */
export function resolveRestDuration(planExercise?: Pick<PlannedExercise, 'restSeconds'>): WorkoutRestDuration {
  const planSeconds = planExercise?.restSeconds ?? null;
  return planSeconds === null
    ? { seconds: WORKOUT_REST_DEFAULT_SECONDS, source: 'default' }
    : { seconds: planSeconds, source: 'plan' };
}

export function getRestPhase(rest: WorkoutRest | undefined, now: number): WorkoutRestPhase {
  if (rest === undefined) {
    return 'idle';
  }

  return now < rest.endsAt ? 'running' : 'due';
}

/** Оставшиеся секунды с округлением вверх: «0:00» не появляется раньше окончания. */
export function getRestRemainingSeconds(rest: WorkoutRest | undefined, now: number): number {
  if (rest === undefined) {
    return 0;
  }

  return Math.max(0, Math.ceil((rest.endsAt - now) / MS_PER_SECOND));
}

/** Время отдыха «м:сс». */
export function formatRestClock(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = String(seconds % SECONDS_PER_MINUTE).padStart(2, '0');
  return `${minutes}:${rest}`;
}

/** Отметка подхода запускает отдых, если у упражнения остались неотмеченные подходы с целью плана. */
export function shouldAutoStartRest(sets: readonly WorkoutSetMark[]): boolean {
  return sets.some(set => set.target !== null && set.status === 'pending');
}
