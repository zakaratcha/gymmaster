import {
  type Measure,
  type MeasureDraft,
  type MeasureKind,
  measureKinds,
  type ReadyMeasureId,
  readyMeasures
} from './exerciseMeasures.models.ts';

export function isReadyMeasureId(value: string): value is ReadyMeasureId {
  return readyMeasures.some(measure => measure.id === value);
}

export function isMeasureKind(value: string): value is MeasureKind {
  const kinds: readonly string[] = measureKinds;
  return kinds.includes(value);
}

/** Мера уже есть: готовая или заведённая у тренера. */
export function isExistingMeasure(measure: MeasureDraft): measure is Measure {
  return 'id' in measure;
}
