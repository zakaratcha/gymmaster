import type { WorkoutFocus } from './workoutSessions.models.ts';

export function isWorkoutFocus(value: unknown): value is WorkoutFocus {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const position: unknown = Reflect.get(value, 'position');
  const exerciseId: unknown = Reflect.get(value, 'exerciseId');
  return typeof position === 'number' && Number.isInteger(position) && position >= 0 && typeof exerciseId === 'string';
}
