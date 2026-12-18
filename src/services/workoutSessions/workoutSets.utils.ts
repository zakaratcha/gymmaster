import type { WorkoutSetMark, WorkoutSetMarkExercise } from './workoutSessions.models.ts';

/** Неотмеченные подходы становятся пропущенными, выполненные и пропущенные не меняются. */
export function skipPendingSets<T extends Pick<WorkoutSetMark, 'status'>>(sets: readonly T[]): T[] {
  return sets.map(set => (set.status === 'pending' ? { ...set, status: 'skipped' } : set));
}

/** План по упражнению закрыт: у него есть подходы с целью плана и нет неотмеченных подходов. */
export function isExercisePlanClosed(sets: readonly WorkoutSetMark[]): boolean {
  return sets.some(set => set.target !== null) && sets.every(set => set.status !== 'pending');
}

/**
 * Тренер не приступал к упражнению: есть неотмеченный подход и нет ни одного выполненного. Такие упражнения убирает
 * завершение с удалением; упражнение без подходов или только с пропущенными остаётся.
 */
export function isUnmarkedExercise(sets: readonly Pick<WorkoutSetMark, 'status'>[]): boolean {
  return sets.some(set => set.status === 'pending') && !sets.some(set => set.status === 'done');
}

export function countPendingSets(exercises: readonly WorkoutSetMarkExercise[]): number {
  return exercises.reduce((total, exercise) => total + exercise.sets.filter(set => set.status === 'pending').length, 0);
}
