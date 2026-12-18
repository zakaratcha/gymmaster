import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import type { DraftValues, SetValue, SetValueInput, WeightRepsSet } from './setValues.models.ts';

const WEIGHT_ID = 'weight';
const REPS_ID = 'reps';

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

/** Подходы с повторами; отсутствующий вес — нулевой, подходов без повторов в результате нет. */
export function toWeightRepsSets(
  sets: readonly { readonly values: readonly (SetValue | SetValueInput)[] }[]
): WeightRepsSet[] {
  return sets.flatMap(({ values }) => {
    const valueById = new Map(values.map(item => ['measure' in item ? item.measure.id : item.measureId, item.value]));
    const reps = valueById.get(REPS_ID) ?? null;
    return reps === null ? [] : [{ reps, weightKg: valueById.get(WEIGHT_ID) ?? 0 }];
  });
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

/** Меры, у которых в интерфейсе есть поле, в порядке полей: повторы, вес. */
export function listFieldMeasures(measures: readonly Measure[]): readonly Measure[] {
  return [REPS_ID, WEIGHT_ID].flatMap(id => measures.filter(measure => measure.id === id));
}

/** Меры, для которых в интерфейсе пока нет поля: все, кроме повторов и веса. */
export function listUnsupportedMeasures(measures: readonly Measure[]): readonly Measure[] {
  return measures.filter(({ id }) => id !== WEIGHT_ID && id !== REPS_ID);
}

export function toDraftValues(values: readonly SetValue[]): DraftValues {
  return Object.fromEntries(values.map(({ measure, value }) => [measure.id, value === null ? '' : `${value}`]));
}

/** Значение из текста поля: пустой текст — `null`, не число — `NaN`. */
export function parseDraftValue(text: string): number | null {
  const trimmed = text.trim();
  return trimmed.length === 0 ? null : Number(trimmed);
}

/** Значения формы для запроса в порядке мер. Корректность значений проверяет вызывающий. */
export function toSetValueInputs(measures: readonly Measure[], values: DraftValues): SetValueInput[] {
  return measures.map(({ id }) => ({ measureId: id, value: parseDraftValue(values[id] ?? '') }));
}

/** Ошибка формы: значение меры нельзя сохранить в подходе упражнения. */
export function describeInvalidValue({ id, name }: Measure, exerciseName: string): string {
  switch (id) {
    case REPS_ID: {
      return `Повторы для «${exerciseName}» должны быть положительным целым числом`;
    }
    case WEIGHT_ID: {
      return `Вес для «${exerciseName}» должен быть неотрицательным числом`;
    }
    default: {
      return `«${name}» для «${exerciseName}» пока не вводится`;
    }
  }
}
