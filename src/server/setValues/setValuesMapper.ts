import { isArray } from '../../services/util/typeGuards/isArray.ts';

/** Значение меры из запроса: само значение проверяется вместе с мерами упражнения. */
export type RawSetValue = {
  readonly measureId: string;
  readonly value: unknown;
};

type SetValuesParseResult =
  | { readonly ok: true; readonly value: readonly RawSetValue[] }
  | { readonly ok: false; readonly error: string };

const INVALID_VALUES: SetValuesParseResult = { ok: false, error: 'Поле values должно быть списком значений мер' };

/** Форма поля `values` подхода: список `{ measureId, value }`. */
export function parseSetValues(value: unknown): SetValuesParseResult {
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
