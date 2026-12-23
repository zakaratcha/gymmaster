import { type Measure, readyMeasures } from '../../services/exercises/exerciseMeasures.models.ts';
import { isReadyMeasureId } from '../../services/exercises/exerciseMeasures.typeguards.ts';
import type { CustomMeasureRow } from '../db/schema.ts';

export type MeasureUsage = {
  readonly id: string;
  readonly name: string;
  readonly archivedAt: string | null;
};

export type DeleteCustomMeasureResult =
  | { readonly result: 'deleted' }
  | { readonly result: 'not_found' }
  /** Названия упражнений, в подходах которых мера записана в завершённых тренировках, по алфавиту. */
  | { readonly result: 'recorded'; readonly name: string; readonly exerciseNames: readonly string[] }
  | {
      readonly result: 'used';
      readonly name: string;
      /** Упражнения, рабочие и архивные, в которых стоит мера, по алфавиту. */
      readonly exercises: readonly MeasureUsage[];
      /** Значения меры записаны в планах или идущих тренировках. */
      readonly recorded: boolean;
    };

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
