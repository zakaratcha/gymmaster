import type { WeightRepsSet } from '../../../src/services/setValues/setValues.models';
import { parseWeightRepsSets } from './setValues';

export type PlanTextExercise = {
  readonly name: string;
  readonly sets: readonly WeightRepsSet[];
};

/** Упражнения плана вида «Присед 8×80.5, 10×82.5; Жим 10×50»: названия и подходы. */
export function parsePlanText(planText: string): PlanTextExercise[] {
  return planText.split(';').map(part => {
    const text = part.trim();
    const setsStart = text.search(/\d/);
    const name = text.slice(0, Math.max(setsStart, 0)).trim();
    if (setsStart <= 0 || name === '') {
      throw new Error(`Некорректное упражнение плана "${part}"`);
    }

    return { name, sets: parseWeightRepsSets(text.slice(setsStart)) };
  });
}
