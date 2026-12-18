import { type Measure, type ReadyMeasureId, readyMeasures } from '../exercises/exerciseMeasures.models.ts';
import type { DraftValues, SetValue, SetValueInput } from './setValues.models.ts';

/** Данные для модульных тестов: меры и значения подхода. */
function ready(id: ReadyMeasureId): Measure {
  const measure = readyMeasures.find(item => item.id === id);
  if (measure === undefined) {
    throw new Error(`Нет готовой меры ${id}`);
  }
  return measure;
}

export const weight = ready('weight');
export const reps = ready('reps');
export const time = ready('time');
export const distance = ready('distance');
export const speed = ready('speed');

/** Значения подхода упражнения с мерами «Вес», «Повторы». */
export function weightRepsValues(repsValue: number | null, weightKg: number | null): SetValue[] {
  return [
    { measure: weight, value: weightKg },
    { measure: reps, value: repsValue }
  ];
}

/** То же в запросе. */
export function weightRepsInput(repsValue: number | null, weightKg: number | null): SetValueInput[] {
  return [
    { measureId: 'weight', value: weightKg },
    { measureId: 'reps', value: repsValue }
  ];
}

/** То же в черновике. */
export function weightRepsDraft(repsText: string, weightText: string): DraftValues {
  return { weight: weightText, reps: repsText };
}
