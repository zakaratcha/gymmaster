import type { WorkoutFocus, WorkoutSessionExercise } from './workoutSessions.models.ts';

export function resolveFocusPosition(
  exercises: readonly Pick<WorkoutSessionExercise, 'exerciseId'>[],
  focus: WorkoutFocus | null
): number {
  if (exercises.length === 0) {
    return -1;
  }

  if (focus === null) {
    return 0;
  }

  if (exercises[focus.position]?.exerciseId === focus.exerciseId) {
    return focus.position;
  }

  let nearest = -1;
  for (const [index, exercise] of exercises.entries()) {
    if (exercise?.exerciseId !== focus.exerciseId) {
      continue;
    }

    if (nearest === -1 || Math.abs(index - focus.position) < Math.abs(nearest - focus.position)) {
      nearest = index;
    }
  }

  return nearest === -1 ? 0 : nearest;
}

export function positionAfterRemove(current: number, removed: number, lengthAfter: number): number {
  if (lengthAfter === 0) {
    return -1;
  }

  if (removed < current) {
    return current - 1;
  }

  if (removed === current) {
    return Math.min(current, lengthAfter - 1);
  }

  return current;
}

export function positionAfterMove(current: number, from: number, to: number): number {
  if (from === current) {
    return to;
  }

  if (from < current && to >= current) {
    return current - 1;
  }

  if (from > current && to <= current) {
    return current + 1;
  }

  return current;
}
