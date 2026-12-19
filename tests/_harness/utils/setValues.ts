import { expect } from '@playwright/test';
import type { Locator } from 'playwright';

import { defaultMeasures } from '../../../src/services/exercises/exerciseMeasures.models';
import type { Exercise } from '../../../src/services/exercises/exercises.models';
import type { PlannedExerciseInput } from '../../../src/services/plans/plans.models';
import type { SetValue, SetValueInput } from '../../../src/services/setValues/setValues.models';

/** Краткая запись подхода упражнения с мерами «Вес» и «Повторы» для подготовки данных. */
export type WeightRepsSet = {
  readonly reps: number;
  readonly weightKg: number;
};

type SetWithValues = { readonly values: readonly SetValue[] };

const EMPTY = '—';

/** Подход вида «8×80.5»: повторы и вес. */
export function parseWeightRepsSet(text: string): WeightRepsSet {
  const match = /^(?<reps>\d+)×(?<weight>\d+(?:\.\d+)?)$/.exec(text.trim());
  if (match?.groups?.reps === undefined || match.groups.weight === undefined) {
    throw new Error(`Некорректный подход «${text}»`);
  }

  return { reps: Number(match.groups.reps), weightKg: Number(match.groups.weight) };
}

/** Подходы вида «8×80, 6×90». */
export function parseWeightRepsSets(text: string): WeightRepsSet[] {
  return text.split(',').map(set => parseWeightRepsSet(set));
}

/** Подход запроса API для упражнения с мерами «Вес» и «Повторы». */
export function toSetInput({ reps, weightKg }: WeightRepsSet): { readonly values: readonly SetValueInput[] } {
  return {
    values: [
      { measureId: 'weight', value: weightKg },
      { measureId: 'reps', value: reps }
    ]
  };
}

/** Тот же подход в ответе API. */
export function toStoredSet({ reps, weightKg }: WeightRepsSet): SetWithValues {
  return {
    values: defaultMeasures.map(measure => ({ measure, value: measure.id === 'weight' ? weightKg : reps }))
  };
}

/** Значения подхода по порядку: «Вес 80.5, Повторы 8, Время —». */
export function formatSetValues({ values }: SetWithValues): string {
  return values.map(({ measure, value }) => `${measure.name} ${value === null ? EMPTY : String(value)}`).join(', ');
}

/** Подход с заполненными «Вес» и «Повторы» — «8×80.5», остальные — по названиям мер. */
export function formatSet(set: SetWithValues): string {
  const [weight, reps] = set.values;
  return set.values.length === 2 &&
    weight?.measure.id === 'weight' &&
    reps?.measure.id === 'reps' &&
    weight.value !== null &&
    reps.value !== null
    ? `${String(reps.value)}×${String(weight.value)}`
    : formatSetValues(set);
}

/** Значения запроса из текста «Вес 80.5, Время —»; «—» целиком — подход без значений. */
export function parseSetValues(text: string, { name: exerciseName, measures }: Exercise): SetValueInput[] {
  if (text.trim() === EMPTY) {
    return [];
  }

  return text.split(',').map(part => {
    const match = /^(?<name>.+) (?<value>\S+)$/.exec(part.trim());
    const measure = measures.find(item => item.name === match?.groups?.name);
    if (measure === undefined) {
      throw new Error(`У упражнения «${exerciseName}» нет меры для значения «${part}»`);
    }

    const value = match?.groups?.value;
    return { measureId: measure.id, value: value === EMPTY ? null : Number(value) };
  });
}

/** Упражнения запроса из строк «упражнение | значения»: подряд идущие строки одного упражнения — его подходы. */
export function parseExerciseRows(
  rows: readonly Readonly<Record<string, string>>[],
  catalog: readonly Exercise[]
): PlannedExerciseInput[] {
  const exercises: { exerciseId: string; sets: { values: SetValueInput[] }[] }[] = [];
  for (const { упражнение: name = '', значения: valuesText = '' } of rows) {
    const exercise = catalog.find(item => item.name === name);
    if (exercise === undefined) {
      throw new Error(`Нет упражнения «${name}»`);
    }

    const set = { values: parseSetValues(valuesText, exercise) };
    const previous = exercises.at(-1);
    if (previous?.exerciseId === exercise.id) {
      previous.sets.push(set);
    } else {
      exercises.push({ exerciseId: exercise.id, sets: [set] });
    }
  }

  return exercises;
}

/** Поле меры в строке подхода: ищется по названию меры, а не по номеру; поле времени — текстовое. */
export function findSetField(row: Locator, measureName: string): Locator {
  const escaped = measureName.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
  const name = new RegExp(String.raw`^${escaped}(?:, [^,]+)?, подход \d+$`);
  return row.getByRole('spinbutton', { name }).or(row.getByRole('textbox', { name }));
}

/** Все поля строки подхода по порядку: «Вес —, Время 1:30». */
export async function readSetFields(row: Locator): Promise<string> {
  const fields = await row.locator('input').evaluateAll(inputs =>
    inputs.map(input => ({
      label: input.getAttribute('aria-label') ?? '',
      value: (input as HTMLInputElement).value
    }))
  );
  return fields.map(({ label, value }) => `${label.split(',', 1)[0] ?? ''} ${value === '' ? EMPTY : value}`).join(', ');
}

const STEP_KEYS: Readonly<Record<string, string>> = { '↑': 'ArrowUp', '↓': 'ArrowDown' };

/** Нажимает в поле клавишу «↑» или «↓». */
export async function pressStepKey(field: Locator, arrow: string): Promise<void> {
  const key = STEP_KEYS[arrow];
  if (key === undefined) {
    throw new Error(`Нет клавиши «${arrow}»`);
  }

  await field.press(key);
}

// Между последним полем подхода и кнопкой копирования стоят не больше двух отметок.
const MAX_TABS = 5;

/** Доходит клавишей Tab от последнего поля подхода до его кнопки и нажимает Enter. */
export async function pressSetButtonFromKeyboard(row: Locator, button: Locator): Promise<void> {
  const page = row.page();
  await row.locator('input').last().focus();
  for (let pressed = 0; pressed < MAX_TABS; pressed += 1) {
    await page.keyboard.press('Tab');
    if (await button.evaluate(element => element === element.ownerDocument.activeElement)) {
      break;
    }
  }
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
}
