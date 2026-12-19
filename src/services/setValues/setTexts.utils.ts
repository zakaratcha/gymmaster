import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import { isReadyMeasureId } from '../exercises/exerciseMeasures.typeguards.ts';
import { formatWorkoutCount } from '../util/format.utils.ts';
import type { DraftValues, SetValue } from './setValues.models.ts';
import { formatTime, normalizeDraftValue } from './setValues.utils.ts';

/** Мера и текст её числа; у пустого значения текста нет. */
type MeasureText = {
  readonly measure: Measure;
  readonly text: string | undefined;
};

const EMPTY_VALUE = '—';

/** Значение с подписью: «80.5 кг», «8 повт.», «1:30», у своей меры — с названием: «Амплитуда 45 см». */
function labelText({ measure, text }: MeasureText): string {
  const { id, name, unit, kind } = measure;
  // Время узнаётся по записи «м:сс», а прочерк без названия ни к какой мере не отнести.
  const named = !isReadyMeasureId(id) || (kind === 'time' && text === undefined);
  const label = id === 'reps' ? 'повт.' : unit;
  return [...(named ? [name] : []), text ?? EMPTY_VALUE, ...(label === undefined ? [] : [label])].join(' ');
}

function isWeightAndReps(items: readonly MeasureText[]): boolean {
  return items.length === 2 && items.every(({ measure }) => measure.id === 'weight' || measure.id === 'reps');
}

function joinTexts(items: readonly MeasureText[]): string {
  if (items.length === 0) {
    return EMPTY_VALUE;
  }

  if (isWeightAndReps(items)) {
    return items.map(item => (item.measure.id === 'reps' ? (item.text ?? EMPTY_VALUE) : labelText(item))).join(' × ');
  }

  return items.map(item => labelText(item)).join(' · ');
}

/** Текст подхода по порядку мер: вес и повторы — «80.5 кг × 8», другие меры — «10 кг · 8 повт. · 1:30». */
export function formatSetText(values: readonly SetValue[]): string {
  return joinTexts(
    values.map(({ measure, value }) => {
      if (value === null) {
        return { measure, text: undefined };
      }
      return { measure, text: measure.kind === 'time' ? formatTime(value) : `${value}` };
    })
  );
}

/** То же для подхода в форме: верное время — «м:сс», некорректное значение — как введено. */
export function formatDraftSetText(measures: readonly Measure[], values: DraftValues): string {
  return joinTexts(
    measures.map(measure => {
      const text = values[measure.id] ?? '';
      return { measure, text: text.trim().length === 0 ? undefined : normalizeDraftValue(measure, text) };
    })
  );
}

/** Подходы через запятую, одинаковые подряд — один раз с их числом: «80 кг × 8 (2 подхода), 85 кг × 6». */
export function formatSetsText(sets: readonly { readonly values: readonly SetValue[] }[]): string {
  const groups: { readonly text: string; count: number }[] = [];
  for (const { values } of sets) {
    const text = formatSetText(values);
    const last = groups.at(-1);
    if (last?.text === text) {
      last.count += 1;
    } else {
      groups.push({ text, count: 1 });
    }
  }

  if (groups.length === 0) {
    return EMPTY_VALUE;
  }

  return groups
    .map(({ text, count }) =>
      count === 1 ? text : `${text} (${formatWorkoutCount(count, 'подход', 'подхода', 'подходов')})`
    )
    .join(', ');
}
