import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import { isMeasureKind } from '../exercises/exerciseMeasures.typeguards.ts';
import { isArray } from '../util/typeGuards/isArray.ts';
import type { DraftValues, SetValue } from './setValues.models.ts';

export function isMeasure(value: unknown): value is Measure {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const unit: unknown = Reflect.get(value, 'unit');
  const kind: unknown = Reflect.get(value, 'kind');
  return (
    typeof Reflect.get(value, 'id') === 'string' &&
    typeof Reflect.get(value, 'name') === 'string' &&
    (unit === undefined || typeof unit === 'string') &&
    typeof kind === 'string' &&
    isMeasureKind(kind)
  );
}

export function isSetValue(value: unknown): value is SetValue {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const measureValue: unknown = Reflect.get(value, 'value');
  return isMeasure(Reflect.get(value, 'measure')) && (measureValue === null || typeof measureValue === 'number');
}

export function isDraftValues(value: unknown): value is DraftValues {
  return (
    typeof value === 'object' &&
    value !== null &&
    !isArray(value) &&
    Object.values(value).every(text => typeof text === 'string')
  );
}
