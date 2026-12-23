import type { Measure } from '../../services/exercises/exerciseMeasures.models.ts';
import type { SetValue } from '../../services/setValues/setValues.models.ts';
import { isArray } from '../../services/util/typeGuards/isArray.ts';
import type { ValidatorResult } from '../common/validatorSchema.ts';

/** Значение меры из запроса: само значение проверяется вместе с мерами упражнения. */
export type RawSetValue = {
  readonly measureId: string;
  readonly value: unknown;
};

/** Значения подхода тренировки и его цели; у подхода без цели значения цели пусты. */
export type SessionSetValues = {
  readonly values: readonly SetValue[];
  readonly targetValues: readonly SetValue[];
};

export type ExerciseMeasures = {
  readonly exerciseId: string;
  readonly measures: readonly Measure[];
};

const INVALID_VALUES: ValidatorResult<readonly RawSetValue[]> = {
  ok: false,
  error: 'Поле values должно быть списком значений мер'
};

/** Форма поля `values` подхода: список `{ measureId, value }`. */
export function parseSetValues(value: unknown): ValidatorResult<readonly RawSetValue[]> {
  if (!isArray(value)) {
    return INVALID_VALUES;
  }

  const values: RawSetValue[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) {
      return INVALID_VALUES;
    }

    const measureId: unknown = Reflect.get(item, 'measureId');
    if (typeof measureId !== 'string') {
      return INVALID_VALUES;
    }

    values.push({ measureId, value: Reflect.get(item, 'value') });
  }

  return { ok: true, value: values };
}

export function findRepeated(inputs: readonly RawSetValue[]): RawSetValue | undefined {
  const seenIds = new Set<string>();
  return inputs.find(({ measureId }) => {
    const repeated = seenIds.has(measureId);
    seenIds.add(measureId);
    return repeated;
  });
}
