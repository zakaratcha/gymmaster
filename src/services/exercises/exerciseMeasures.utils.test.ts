import { describe, expect, it } from 'vitest';

import {
  defaultMeasures,
  MAX_MEASURES,
  type Measure,
  type MeasureDraft,
  type NewMeasure,
  type ReadyMeasureId,
  readyMeasures
} from './exerciseMeasures.models.ts';
import { isExistingMeasure, isMeasureKind, isReadyMeasureId } from './exerciseMeasures.typeguards.ts';
import {
  adoptCustomMeasures,
  buildNewMeasure,
  findMeasureByName,
  formatMeasure,
  formatMeasures,
  formatMeasureWithKind,
  moveMeasureUp,
  toMeasureInputs,
  toMeasureNameKey
} from './exerciseMeasures.utils.ts';

function ready(id: ReadyMeasureId): Measure {
  const measure = readyMeasures.find(item => item.id === id);
  if (measure === undefined) {
    throw new Error(`Нет готовой меры ${id}`);
  }
  return measure;
}

const amplitude: Measure = { id: 'custom-1', name: 'Амплитуда', unit: 'см', kind: 'decimal' };
const leftReps: Measure = { id: 'custom-2', name: 'Повторы левой', kind: 'integer' };
const hold: Measure = { id: 'custom-3', name: 'Удержание', kind: 'time' };

describe('каталог', () => {
  it('содержит готовые меры по порядку', () => {
    expect(readyMeasures).toEqual([
      { id: 'weight', name: 'Вес', unit: 'кг', kind: 'decimal' },
      { id: 'reps', name: 'Повторы', kind: 'integer' },
      { id: 'time', name: 'Время', kind: 'time' },
      { id: 'distance', name: 'Дистанция', unit: 'м', kind: 'decimal' },
      { id: 'speed', name: 'Скорость', unit: 'км/ч', kind: 'decimal' }
    ]);
  });

  it('не повторяет коды и названия', () => {
    expect(new Set(readyMeasures.map(measure => measure.id)).size).toBe(readyMeasures.length);
    expect(new Set(readyMeasures.map(measure => toMeasureNameKey(measure.name))).size).toBe(readyMeasures.length);
  });

  it('умолчание — вес и повторы, не больше предела', () => {
    expect(defaultMeasures).toEqual([ready('weight'), ready('reps')]);
    expect(MAX_MEASURES).toBe(4);
  });
});

describe('isReadyMeasureId, isMeasureKind, isExistingMeasure', () => {
  it('узнают готовую меру по коду', () => {
    expect(isReadyMeasureId('speed')).toBe(true);
    expect(isReadyMeasureId('power')).toBe(false);
    expect(isReadyMeasureId('Вес')).toBe(false);
  });

  it('узнают вид меры', () => {
    expect(isMeasureKind('integer')).toBe(true);
    expect(isMeasureKind('decimal')).toBe(true);
    expect(isMeasureKind('time')).toBe(true);
    expect(isMeasureKind('text')).toBe(false);
  });

  it('отличают имеющуюся меру от новой', () => {
    expect(isExistingMeasure(amplitude)).toBe(true);
    expect(isExistingMeasure({ name: 'Амплитуда', kind: 'decimal' })).toBe(false);
  });
});

describe('toMeasureNameKey', () => {
  it('не различает регистр и лишние пробелы', () => {
    expect(toMeasureNameKey(' вЕС ')).toBe(toMeasureNameKey('Вес'));
    expect(toMeasureNameKey('повторы \t ЛЕВОЙ')).toBe(toMeasureNameKey('Повторы левой'));
  });

  it('различает «ё» и «е»', () => {
    expect(toMeasureNameKey('Подъём')).not.toBe(toMeasureNameKey('Подъем'));
  });

  it('у пустого названия пустой ключ', () => {
    expect(toMeasureNameKey(' \t ')).toBe('');
  });
});

describe('findMeasureByName', () => {
  it('находит меру по ключу названия', () => {
    expect(findMeasureByName(readyMeasures, ' вЕС ')).toBe(ready('weight'));
    expect(findMeasureByName([amplitude, leftReps], 'ПОВТОРЫ  левой')).toBe(leftReps);
  });

  it('без совпадения не находит', () => {
    expect(findMeasureByName(readyMeasures, 'Повторы левой')).toBeUndefined();
    expect(findMeasureByName([{ name: 'Подъём' }], 'Подъем')).toBeUndefined();
    expect(findMeasureByName([], 'Вес')).toBeUndefined();
  });
});

describe('buildNewMeasure', () => {
  it('убирает лишние пробелы в названии и единице', () => {
    expect(buildNewMeasure({ name: ' Повторы   левой ', unit: ' в  минуту ', kind: 'integer' })).toEqual({
      name: 'Повторы левой',
      unit: 'в минуту',
      kind: 'integer'
    });
  });

  it.each([undefined, '', ' \t '])('пустую единицу %j отбрасывает', unit => {
    expect(buildNewMeasure({ name: 'Подход', unit, kind: 'decimal' })).toStrictEqual({
      name: 'Подход',
      kind: 'decimal'
    });
  });

  it('у вида «время» единицу отбрасывает', () => {
    expect(buildNewMeasure({ name: 'Удержание', unit: 'сек', kind: 'time' })).toStrictEqual({
      name: 'Удержание',
      kind: 'time'
    });
  });
});

describe('formatMeasure, formatMeasures', () => {
  it.each<[MeasureDraft, string]>([
    [ready('weight'), 'Вес, кг'],
    [ready('reps'), 'Повторы'],
    [ready('time'), 'Время, мм:сс'],
    [hold, 'Удержание, мм:сс'],
    [amplitude, 'Амплитуда, см'],
    [{ name: 'Подход', kind: 'integer' }, 'Подход']
  ])('%j — «%s»', (measure, text) => {
    expect(formatMeasure(measure)).toBe(text);
  });

  it('меры идут по порядку через « · », вид не назван', () => {
    expect(formatMeasures([ready('time'), amplitude, ready('weight')])).toBe('Время, мм:сс · Амплитуда, см · Вес, кг');
    expect(formatMeasures([leftReps])).toBe('Повторы левой');
    expect(formatMeasures([])).toBe('');
  });
});

describe('formatMeasureWithKind', () => {
  it.each<[MeasureDraft, string]>([
    [leftReps, 'Повторы левой · целое'],
    [amplitude, 'Амплитуда, см · дробное'],
    [{ name: 'Подход', kind: 'integer' }, 'Подход · целое'],
    [{ name: 'Наклон', unit: '°', kind: 'decimal' }, 'Наклон, ° · дробное']
  ])('у своей меры %j назван вид: «%s»', (measure, text) => {
    expect(formatMeasureWithKind(measure)).toBe(text);
  });

  it('у готовых мер вид не назван', () => {
    expect(readyMeasures.map(measure => formatMeasureWithKind(measure))).toEqual([
      'Вес, кг',
      'Повторы',
      'Время, мм:сс',
      'Дистанция, м',
      'Скорость, км/ч'
    ]);
  });

  it('у своей меры вида «время» хватает «мм:сс»', () => {
    expect(formatMeasureWithKind(hold)).toBe('Удержание, мм:сс');
    expect(formatMeasureWithKind({ name: 'Пауза', kind: 'time' })).toBe('Пауза, мм:сс');
  });
});

describe('moveMeasureUp', () => {
  const measures = [ready('weight'), ready('reps'), ready('time')];

  it('меняет меру местами с предыдущей', () => {
    expect(moveMeasureUp(measures, 2)).toEqual([ready('weight'), ready('time'), ready('reps')]);
    expect(moveMeasureUp(measures, 1)).toEqual([ready('reps'), ready('weight'), ready('time')]);
  });

  it.each([0, -1, 3])('с места %d ничего не поднимает', position => {
    expect(moveMeasureUp(measures, position)).toEqual(measures);
  });

  it('не меняет исходный список', () => {
    moveMeasureUp(measures, 1);
    expect(measures).toEqual([ready('weight'), ready('reps'), ready('time')]);
  });
});

describe('toMeasureInputs', () => {
  it('имеющиеся меры передаёт по id, новые — полями, порядок сохраняет', () => {
    const tilt: NewMeasure = { name: 'Наклон', unit: '°', kind: 'decimal' };

    expect(toMeasureInputs([amplitude, tilt, ready('weight')])).toEqual([{ id: 'custom-1' }, tilt, { id: 'weight' }]);
    expect(toMeasureInputs([])).toEqual([]);
  });
});

describe('adoptCustomMeasures', () => {
  it('новая мера становится заведённой, если совпали название, единица и вид', () => {
    const drafts: MeasureDraft[] = [
      ready('weight'),
      { name: 'амплитуда', unit: 'см', kind: 'decimal' },
      { name: 'Повторы левой', kind: 'integer' }
    ];

    expect(adoptCustomMeasures(drafts, [leftReps, amplitude])).toEqual([ready('weight'), amplitude, leftReps]);
  });

  it.each<[string, NewMeasure]>([
    ['названием', { name: 'Наклон', unit: 'см', kind: 'decimal' }],
    ['единицей', { name: 'Амплитуда', unit: 'м', kind: 'decimal' }],
    ['отсутствием единицы', { name: 'Амплитуда', kind: 'decimal' }],
    ['видом', { name: 'Амплитуда', unit: 'см', kind: 'integer' }]
  ])('мера, которая отличается %s, остаётся новой', (_difference, draft) => {
    expect(adoptCustomMeasures([draft], [amplitude])).toEqual([draft]);
  });

  it('имеющиеся меры не трогает, даже если их нет в списке', () => {
    expect(adoptCustomMeasures([leftReps, ready('reps')], [amplitude])).toEqual([leftReps, ready('reps')]);
  });

  it('без заведённых мер ничего не меняет', () => {
    const draft: NewMeasure = { name: 'Амплитуда', kind: 'integer' };
    expect(adoptCustomMeasures([draft], [])).toEqual([draft]);
  });
});
