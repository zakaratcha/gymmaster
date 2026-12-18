import { collapseSpaces } from '../util/text.utils.ts';
import type { Measure, MeasureDraft, MeasureInput, NewMeasure } from './exerciseMeasures.models.ts';
import { isExistingMeasure, isReadyMeasureId } from './exerciseMeasures.typeguards.ts';

/** Ключ сравнения названий мер: без регистра и лишних пробелов; «ё» и «е» различаются. */
export function toMeasureNameKey(name: string): string {
  return collapseSpaces(name).toLowerCase();
}

export function findMeasureByName<T extends { readonly name: string }>(
  measures: readonly T[],
  name: string
): T | undefined {
  const key = toMeasureNameKey(name);
  return measures.find(measure => toMeasureNameKey(measure.name) === key);
}

/** Мера в сохраняемом виде: без лишних пробелов, без пустой единицы и без единицы у вида «время». */
export function buildNewMeasure({ name, unit = '', kind }: NewMeasure): NewMeasure {
  const cleanUnit = kind === 'time' ? '' : collapseSpaces(unit);
  return { name: collapseSpaces(name), ...(cleanUnit.length > 0 && { unit: cleanUnit }), kind };
}

/** «Вес, кг», «Время, мм:сс», «Повторы». */
export function formatMeasure({ name, unit, kind }: MeasureDraft): string {
  const suffix = kind === 'time' ? 'мм:сс' : unit;
  return suffix === undefined ? name : `${name}, ${suffix}`;
}

/** Меры одной строкой: «Вес, кг · Повторы». */
export function formatMeasures(measures: readonly MeasureDraft[]): string {
  return measures.map(measure => formatMeasure(measure)).join(' · ');
}

/** Мера в настройке: у своей меры с числом назван и вид — «Амплитуда, см · дробное». */
export function formatMeasureWithKind(measure: MeasureDraft): string {
  const text = formatMeasure(measure);
  if (measure.kind === 'time' || (isExistingMeasure(measure) && isReadyMeasureId(measure.id))) {
    return text;
  }

  return `${text} · ${measure.kind === 'integer' ? 'целое' : 'дробное'}`;
}

/** Меняет меру местами с предыдущей; первая остаётся на месте. */
export function moveMeasureUp<T extends MeasureDraft>(measures: readonly T[], position: number): T[] {
  const moved = [...measures];
  const current = moved[position];
  const previous = moved[position - 1];
  if (current !== undefined && previous !== undefined) {
    moved[position - 1] = current;
    moved[position] = previous;
  }

  return moved;
}

/** Меры в теле запроса: имеющиеся — по `id`, новые — полями целиком. */
export function toMeasureInputs(measures: readonly MeasureDraft[]): MeasureInput[] {
  return measures.map(measure => (isExistingMeasure(measure) ? { id: measure.id } : measure));
}

/** Заменяет новую меру на заведённую у тренера, если у них совпали название, единица и вид. */
export function adoptCustomMeasures(
  drafts: readonly MeasureDraft[],
  customMeasures: readonly Measure[]
): MeasureDraft[] {
  return drafts.map(draft => {
    if (isExistingMeasure(draft)) {
      return draft;
    }

    const known = findMeasureByName(customMeasures, draft.name);
    return known !== undefined && known.unit === draft.unit && known.kind === draft.kind ? known : draft;
  });
}
