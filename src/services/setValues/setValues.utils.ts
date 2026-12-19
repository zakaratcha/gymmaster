import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import type { DraftValues, SetValue, SetValueInput } from './setValues.models.ts';

const WEIGHT_ID = 'weight';

/** Значение подходит виду меры: вес не меньше 0, остальные больше 0, целое и время — без дробной части. */
export function isMeasureValueValid({ id, kind }: Measure, value: unknown): boolean {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return false;
  }
  if (kind !== 'decimal') {
    return Number.isInteger(value) && value > 0;
  }

  return id === WEIGHT_ID ? value >= 0 : value > 0;
}

/** Каким должно быть значение: «должно быть …». */
export function describeMeasureValue({ id, kind }: Measure): string {
  switch (kind) {
    case 'integer': {
      return 'положительным целым числом';
    }
    case 'time': {
      return 'положительным целым числом секунд';
    }
    case 'decimal': {
      return id === WEIGHT_ID ? 'неотрицательным числом' : 'положительным числом';
    }
  }
}

/**
 * Шаг числового поля меры; у времени поле текстовое, шага нет. Вес — `any`: браузер меняет его на 1, сохраняет дробную
 * часть и не считает дробное значение ошибкой.
 */
export function getValueStep({ id, kind }: Measure): 'any' | '0.1' | '1' | undefined {
  switch (kind) {
    case 'integer': {
      return '1';
    }
    case 'time': {
      return undefined;
    }
    case 'decimal': {
      return id === WEIGHT_ID ? 'any' : '0.1';
    }
  }
}

/** Значения в порядке мер: значения других мер отброшены, недостающие пусты. */
export function alignSetValues(measures: readonly Measure[], values: readonly SetValue[]): SetValue[] {
  const valueById = new Map(values.map(({ measure, value }) => [measure.id, value]));
  return measures.map(measure => ({ measure, value: valueById.get(measure.id) ?? null }));
}

/**
 * Меры, из-за которых подход нельзя сохранить выполненным. `storedDoneValues` — значения подхода, который уже сохранён
 * выполненным: мера, пустая и в нём, появилась позже отметки и не мешает.
 */
export function findUnfilledMeasures(
  values: readonly SetValue[],
  storedDoneValues?: readonly SetValue[]
): readonly Measure[] {
  const unfilled = values.filter(({ value }) => value === null).map(({ measure }) => measure);
  if (storedDoneValues === undefined) {
    return unfilled;
  }

  const filledIds = new Set(storedDoneValues.filter(({ value }) => value !== null).map(({ measure }) => measure.id));
  return unfilled.filter(({ id }) => filledIds.has(id));
}

// Пустое значение равно отсутствующему, отсутствующий вес — нулевому.
function toComparableValues(values: readonly SetValue[]): ReadonlyMap<string, number> {
  const comparable = new Map<string, number>([[WEIGHT_ID, 0]]);
  for (const { measure, value } of values) {
    if (value !== null) {
      comparable.set(measure.id, value);
    }
  }

  return comparable;
}

/** Подходы равны по числу, порядку и значениям всех мер. */
export function areSetsEqual(
  first: readonly { readonly values: readonly SetValue[] }[],
  second: readonly { readonly values: readonly SetValue[] }[]
): boolean {
  if (first.length !== second.length) {
    return false;
  }

  return first.every((firstSet, index) => {
    const firstValues = toComparableValues(firstSet.values);
    const secondValues = toComparableValues(second[index]?.values ?? []);
    return (
      firstValues.size === secondValues.size && [...firstValues].every(([id, value]) => secondValues.get(id) === value)
    );
  });
}

/** Новый список, где сразу после подхода `position` стоит его копия; нет такой позиции — нет и копии. */
export function insertSetCopy<T>(sets: readonly T[], position: number, copy: (set: T) => T): T[] {
  return sets.flatMap((set, index) => (index === position ? [set, copy(set)] : [set]));
}

/** Секунды как «м:сс»: `59` — `0:59`, `6000` — `100:00`. */
export function formatTime(seconds: number): string {
  const rest = `${seconds % 60}`.padStart(2, '0');
  return `${Math.floor(seconds / 60)}:${rest}`;
}

/** Значения для полей формы: пустое — `''`, время — «м:сс». */
export function toDraftValues(values: readonly SetValue[]): DraftValues {
  return Object.fromEntries(
    values.map(({ measure, value }) => {
      if (value === null) {
        return [measure.id, ''];
      }
      return [measure.id, measure.kind === 'time' ? formatTime(value) : `${value}`];
    })
  );
}

// «мм:сс» или одни цифры: до двух — секунды, от трёх последние две — секунды, остальные — минуты.
function parseTime(text: string): number {
  if (/^\d{1,2}$/.test(text)) {
    return Number(text);
  }

  const match = /^(\d+):?([0-5]\d)$/.exec(text);
  return match === null ? Number.NaN : Number(match[1]) * 60 + Number(match[2]);
}

/** Значение из текста поля: пустой текст — `null`, нечитаемый — `NaN`, время — секунды. */
export function parseDraftValue({ kind }: Measure, text: string): number | null {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return null;
  }

  return kind === 'time' ? parseTime(trimmed) : Number(trimmed);
}

/** Текст поля после ввода: верное время — «м:сс», остальное не меняется. */
export function normalizeDraftValue(measure: Measure, text: string): string {
  const value = parseDraftValue(measure, text);
  return measure.kind === 'time' && value !== null && isMeasureValueValid(measure, value) ? formatTime(value) : text;
}

/** Значения формы для запроса в порядке мер. Корректность значений проверяет вызывающий. */
export function toSetValueInputs(measures: readonly Measure[], values: DraftValues): SetValueInput[] {
  return measures.map(measure => ({
    measureId: measure.id,
    value: parseDraftValue(measure, values[measure.id] ?? '')
  }));
}

/**
 * Подсказка о пустом или неверном значении: «Повторы — целое число больше 0». `value` — результат `parseDraftValue`:
 * `NaN` отличает неверную запись времени от пустого и нулевого.
 */
export function describeValueHint({ id, name, kind }: Measure, value: number | null): string {
  switch (kind) {
    case 'integer': {
      return `${name} — целое число больше 0`;
    }
    case 'time': {
      return Number.isNaN(value) ? `${name} — мм:сс, секунды от 00 до 59` : `${name} — больше 0:00`;
    }
    case 'decimal': {
      return id === WEIGHT_ID ? `${name} — число не меньше 0` : `${name} — число больше 0`;
    }
  }
}
