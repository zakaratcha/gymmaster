import { isReadyMeasureId } from '../exercises/exerciseMeasures.typeguards.ts';
import type { DraftValues, SetValue } from '../setValues/setValues.models.ts';
import { formatTime } from '../setValues/setValues.utils.ts';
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

/** Значение меры с единицей: «80.5 кг», «8 повт.», «1:30», у своей — с названием: «Амплитуда 45 см». Пустое — «—». */
function formatSetValue({ measure, value }: SetValue): string {
  if (value === null) {
    return EMPTY_VALUE;
  }

  const { id, name, kind } = measure;
  const text = kind === 'time' ? formatTime(value) : `${value}`;
  const unit = id === 'reps' ? 'повт.' : measure.unit;
  return [...(isReadyMeasureId(id) ? [] : [name]), text, ...(unit === undefined ? [] : [unit])].join(' ');
}

/** Цель подхода: только повторы и вес — «8 × 80.5 кг», иначе значения всех мер по порядку — «10 кг · 8 повт. · 1:30». */
export function formatTargetText(values: readonly SetValue[]): string {
  const valueById = new Map(values.map(({ measure, value }) => [measure.id, value]));
  const reps = valueById.get('reps');
  const weight = valueById.get('weight');
  if (valueById.size === 2 && reps !== undefined && weight !== undefined) {
    return `${reps ?? EMPTY_VALUE} × ${weight ?? EMPTY_VALUE} кг`;
  }

  return values.length === 0 ? EMPTY_VALUE : values.map(value => formatSetValue(value)).join(' · ');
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
