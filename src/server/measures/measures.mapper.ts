import { type Measure, readyMeasures } from '../../services/exercises/exerciseMeasures.models.ts';
import { isReadyMeasureId } from '../../services/exercises/exerciseMeasures.typeguards.ts';
import type { CustomMeasureRow, ExerciseRow } from '../db/schema.ts';

export function toCustomMeasure({ id, name, unit, kind }: CustomMeasureRow): Measure {
  return { id, name, ...(unit === null ? {} : { unit }), kind };
}

/** Мера строки, в которой записан либо код готовой меры, либо своя мера. */
export function toStoredMeasure(
  readyMeasure: string | null,
  customMeasure: CustomMeasureRow | null
): Measure | undefined {
  return customMeasure === null ? readyMeasures.find(({ id }) => id === readyMeasure) : toCustomMeasure(customMeasure);
}

/** Колонки меры в строке по её `id`. */
export function toMeasureColumns(id: string): { readonly readyMeasure: string } | { readonly customMeasureId: string } {
  return isReadyMeasureId(id) ? { readyMeasure: id } : { customMeasureId: id };
}

/** Отказ в удалении своей меры: где она стоит, что сделать и что при этом пропадёт. Правки в архиве нет, поэтому про него сказано отдельно. */
export function formatMeasureInUseError(
  measureName: string,
  exercises: readonly Pick<ExerciseRow, 'archivedAt' | 'name'>[],
  recorded: boolean
): string {
  const names = exercises.map(({ name, archivedAt }) => `«${name}»${archivedAt === null ? '' : ' (в архиве)'}`);
  const archivedHint = exercises.some(({ archivedAt }) => archivedAt !== null)
    ? ', архивные для этого верните из архива'
    : '';
  const recordedHint = recorded ? '. Значения меры в планах и идущих тренировках при этом пропадут' : '';
  return (
    `Мера «${measureName}» стоит в упражнениях: ${names.join(', ')}. ` +
    `Сначала уберите её из них и сохраните упражнения${archivedHint}${recordedHint}`
  );
}

/** Отказ в удалении своей меры, записанной в завершённых тренировках: они не меняются. */
export function formatMeasureRecordedError(measureName: string, exerciseNames: readonly string[]): string {
  const names = exerciseNames.map(name => `«${name}»`).join(', ');
  return `Меру «${measureName}» нельзя удалить: её значения записаны в завершённых тренировках с упражнениями: ${names}`;
}
