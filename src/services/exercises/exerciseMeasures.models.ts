/** Вид меры: целое число, дробное число или время мм:сс. */
export type MeasureKind = 'integer' | 'decimal' | 'time';

export const measureKinds: readonly MeasureKind[] = ['integer', 'decimal', 'time'];

/** Мера, у которой есть id: готовая или своя мера тренера. */
export type Measure = {
  readonly id: string;
  readonly name: string;
  /** У вида `time` единицы нет: значение записывается как мм:сс. */
  readonly unit?: string;
  readonly kind: MeasureKind;
};

/** Своя мера, которой у тренера ещё нет. */
export type NewMeasure = Omit<Measure, 'id'>;

/** Мера в форме упражнения. */
export type MeasureDraft = Measure | NewMeasure;

/** Мера в запросе: имеющаяся — по `id`, новая — полями без `id`. */
export type MeasureInput = { readonly id: string } | NewMeasure;

const readyMeasureCatalog = [
  { id: 'weight', name: 'Вес', unit: 'кг', kind: 'decimal' },
  { id: 'reps', name: 'Повторы', kind: 'integer' },
  { id: 'time', name: 'Время', kind: 'time' },
  { id: 'distance', name: 'Дистанция', unit: 'м', kind: 'decimal' },
  { id: 'speed', name: 'Скорость', unit: 'км/ч', kind: 'decimal' }
] as const;

export type ReadyMeasureId = (typeof readyMeasureCatalog)[number]['id'];

export type ReadyMeasure = Measure & {
  readonly id: ReadyMeasureId;
};

/** Готовые меры в том порядке, в котором их предлагает форма. */
export const readyMeasures: readonly ReadyMeasure[] = readyMeasureCatalog;

/** Меры упражнения, у которого их не задали. */
export const defaultMeasures: readonly Measure[] = readyMeasureCatalog.filter(
  ({ id }) => id === 'weight' || id === 'reps'
);

export const MAX_MEASURES = 4;
