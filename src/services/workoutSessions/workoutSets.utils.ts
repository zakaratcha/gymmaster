import type { DraftValues, SetValue } from '../setValues/setValues.models.ts';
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

const EMPTY_VALUE = '—';

/** Повторы и вес цели: «8 × 80.5 кг», с одной из мер — «15 повт.» или «10 кг», без них и вместо пустого — «—». */
export function formatTargetText(values: readonly SetValue[]): string {
  const textById = new Map(values.map(({ measure, value }) => [measure.id, value === null ? EMPTY_VALUE : `${value}`]));
  const reps = textById.get('reps');
  const weight = textById.get('weight');
  if (reps === undefined) {
    return weight === undefined ? EMPTY_VALUE : `${weight} кг`;
  }

  return weight === undefined ? `${reps} повт.` : `${reps} × ${weight} кг`;
}

const VALUE_UNITS = [
  ['reps', 'повт.'],
  ['weight', 'кг']
] as const;

/** Имеющиеся у подхода повторы и вес: «8 повт.», «80.5 кг», вместо пустого — «—». */
export function describeValues(values: DraftValues): string[] {
  return VALUE_UNITS.flatMap(([id, unit]) => {
    const text = values[id];
    return text === undefined ? [] : [`${text === '' ? EMPTY_VALUE : text} ${unit}`];
  });
}

/** Заполненные повторы и вес подхода; если нет ни того ни другого — «—». */
export function describeFilledValues(values: DraftValues): string[] {
  const texts = describeValues(Object.fromEntries(Object.entries(values).filter(([, text]) => text !== '')));
  return texts.length === 0 ? [EMPTY_VALUE] : texts;
}
