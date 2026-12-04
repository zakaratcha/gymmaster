export type PlanTextExercise = {
  readonly name: string;
  readonly sets: { readonly reps: number; readonly weightKg: number }[];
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

    const sets = text
      .slice(setsStart)
      .split(',')
      .map(set => {
        const setMatch = /^(?<reps>\d+)×(?<weight>\d+(?:\.\d+)?)$/.exec(set.trim());
        if (setMatch?.groups?.reps === undefined || setMatch.groups.weight === undefined) {
          throw new Error(`Некорректный подход плана "${set}"`);
        }

        return { reps: Number(setMatch.groups.reps), weightKg: Number(setMatch.groups.weight) };
      });

    return { name, sets };
  });
}
