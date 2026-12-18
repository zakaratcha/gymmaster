import { describe, expect, it } from 'vitest';

import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import { distance, reps, speed, time, weight } from './setValues.fixtures.ts';
import type { SetValue } from './setValues.models.ts';
import { isDraftValues, isMeasure, isSetValue } from './setValues.typeguards.ts';
import {
  alignSetValues,
  areSetsEqual,
  describeInvalidValue,
  describeMeasureValue,
  findUnfilledMeasures,
  isMeasureValueValid,
  listFieldMeasures,
  listUnsupportedMeasures,
  parseDraftValue,
  toDraftValues,
  toSetValueInputs,
  toWeightRepsSets
} from './setValues.utils.ts';

const amplitude: Measure = { id: 'custom-1', name: 'Амплитуда', unit: 'см', kind: 'decimal' };
const jumps: Measure = { id: 'custom-2', name: 'Прыжки', kind: 'integer' };
const hold: Measure = { id: 'custom-3', name: 'Удержание', kind: 'time' };

function set(...values: readonly (readonly [Measure, number | null])[]): { readonly values: readonly SetValue[] } {
  return { values: values.map(([measure, value]) => ({ measure, value })) };
}

describe('isMeasureValueValid', () => {
  it.each<[string, Measure, number, boolean]>([
    ['вес 0', weight, 0, true],
    ['вес 80.5', weight, 80.5, true],
    ['вес -1', weight, -1, false],
    ['повторы 0', reps, 0, false],
    ['повторы 1', reps, 1, true],
    ['повторы 1.5', reps, 1.5, false],
    ['повторы -1', reps, -1, false],
    ['время 0', time, 0, false],
    ['время 1', time, 1, true],
    ['время 90.5', time, 90.5, false],
    ['дистанция 0', distance, 0, false],
    ['дистанция 0.1', distance, 0.1, true],
    ['дистанция -0.1', distance, -0.1, false],
    ['скорость 0', speed, 0, false],
    ['своя дробная 0', amplitude, 0, false],
    ['своя дробная 45.5', amplitude, 45.5, true],
    ['своя целая 1.5', jumps, 1.5, false],
    ['своя целая 2', jumps, 2, true],
    ['своё время 0', hold, 0, false],
    ['своё время 30', hold, 30, true]
  ])('%s', (_title, measure, value, valid) => {
    expect(isMeasureValueValid(measure, value)).toBe(valid);
  });

  it.each([weight, reps, time, distance, amplitude, jumps, hold])('у меры $name не число недопустимо', measure => {
    for (const value of ['8', '', Number.NaN, Number.POSITIVE_INFINITY, null, undefined, true, {}]) {
      expect(isMeasureValueValid(measure, value)).toBe(false);
    }
  });
});

describe('describeMeasureValue', () => {
  it.each<[Measure, string]>([
    [weight, 'неотрицательным числом'],
    [reps, 'положительным целым числом'],
    [time, 'положительным целым числом секунд'],
    [distance, 'положительным числом'],
    [speed, 'положительным числом'],
    [amplitude, 'положительным числом'],
    [jumps, 'положительным целым числом'],
    [hold, 'положительным целым числом секунд']
  ])('$name', (measure, text) => {
    expect(describeMeasureValue(measure)).toBe(text);
  });
});

describe('alignSetValues', () => {
  it('отбрасывает значение убранной меры', () => {
    expect(alignSetValues([reps], set([weight, 80], [reps, 8]).values)).toEqual(set([reps, 8]).values);
  });

  it('добавленная мера пуста', () => {
    expect(alignSetValues([weight, reps, time], set([weight, 80], [reps, 8]).values)).toEqual(
      set([weight, 80], [reps, 8], [time, null]).values
    );
  });

  it('переставляет значения в порядок мер, пустое и нулевое сохраняет', () => {
    expect(alignSetValues([reps, weight], set([weight, 0], [reps, null]).values)).toEqual(
      set([reps, null], [weight, 0]).values
    );
  });

  it('данные меры берёт из списка мер', () => {
    const renamed = { ...amplitude, name: 'Размах' };
    expect(alignSetValues([renamed], set([amplitude, 45]).values)).toEqual(set([renamed, 45]).values);
  });

  it('без мер значений нет, без значений все пусты', () => {
    expect(alignSetValues([], set([weight, 80]).values)).toEqual([]);
    expect(alignSetValues([weight, reps], [])).toEqual(set([weight, null], [reps, null]).values);
  });
});

describe('findUnfilledMeasures', () => {
  it('у заполненного подхода их нет, нулевой вес — заполнен', () => {
    expect(findUnfilledMeasures(set([weight, 0], [reps, 8]).values)).toEqual([]);
    expect(findUnfilledMeasures([])).toEqual([]);
  });

  it('называет все пустые меры по порядку', () => {
    expect(findUnfilledMeasures(set([weight, null], [reps, 8], [time, null]).values)).toEqual([weight, time]);
  });

  it('мера, пустая и в уже выполненном подходе, не считается', () => {
    const stored = set([weight, 80], [reps, 8], [time, null]).values;
    expect(findUnfilledMeasures(set([weight, 85], [reps, 8], [time, null]).values, stored)).toEqual([]);
  });

  it('стёртое записанное значение выполненного подхода считается', () => {
    const stored = set([weight, 80], [reps, 8], [time, null]).values;
    expect(findUnfilledMeasures(set([weight, 80], [reps, null], [time, null]).values, stored)).toEqual([reps]);
  });

  it('мера, которой в сохранённом подходе нет, пуста и в нём', () => {
    expect(findUnfilledMeasures(set([reps, 8], [time, null]).values, set([reps, 8]).values)).toEqual([]);
  });
});

describe('toWeightRepsSets', () => {
  it('берёт повторы и вес из значений ответа и значений запроса', () => {
    expect(
      toWeightRepsSets([
        set([weight, 80.5], [reps, 8]),
        {
          values: [
            { measureId: 'reps', value: 10 },
            { measureId: 'weight', value: 82.5 }
          ]
        }
      ])
    ).toEqual([
      { reps: 8, weightKg: 80.5 },
      { reps: 10, weightKg: 82.5 }
    ]);
  });

  it('отсутствующий и пустой вес — нулевой', () => {
    expect(toWeightRepsSets([set([reps, 15]), set([weight, null], [reps, 12])])).toEqual([
      { reps: 15, weightKg: 0 },
      { reps: 12, weightKg: 0 }
    ]);
  });

  it('подходов без повторов в результате нет', () => {
    expect(toWeightRepsSets([set([time, 60]), set([weight, 80], [reps, null]), set(), set([reps, 5])])).toEqual([
      { reps: 5, weightKg: 0 }
    ]);
  });
});

describe('areSetsEqual', () => {
  it('равны при равных значениях независимо от порядка мер', () => {
    expect(areSetsEqual([set([weight, 80], [reps, 8])], [set([reps, 8], [weight, 80])])).toBe(true);
    expect(areSetsEqual([], [])).toBe(true);
  });

  it.each([
    ['отсутствует', set([reps, 15])],
    ['пуст', set([weight, null], [reps, 15])]
  ])('вес, который %s, равен нулевому', (_title, other) => {
    expect(areSetsEqual([set([weight, 0], [reps, 15])], [other])).toBe(true);
    expect(areSetsEqual([other], [set([weight, 0], [reps, 15])])).toBe(true);
    expect(areSetsEqual([other], [set([weight, 5], [reps, 15])])).toBe(false);
  });

  it('пустое значение равно отсутствующему, но не записанному', () => {
    expect(areSetsEqual([set([reps, 8], [time, null])], [set([reps, 8])])).toBe(true);
    expect(areSetsEqual([set([reps, 8], [time, null])], [set([reps, 8], [time, 60])])).toBe(false);
    expect(areSetsEqual([set([reps, 8], [time, 60])], [set([reps, 8])])).toBe(false);
  });

  it('различает время, повторы, свою меру и саму меру', () => {
    expect(areSetsEqual([set([time, 60])], [set([time, 90])])).toBe(false);
    expect(areSetsEqual([set([weight, 80], [reps, 8])], [set([weight, 80], [reps, 9])])).toBe(false);
    expect(areSetsEqual([set([amplitude, 45])], [set([amplitude, 46])])).toBe(false);
    expect(areSetsEqual([set([time, 60])], [set([hold, 60])])).toBe(false);
  });

  it('различает число и порядок подходов', () => {
    expect(areSetsEqual([set([reps, 8])], [set([reps, 8]), set([reps, 8])])).toBe(false);
    expect(areSetsEqual([set([reps, 8]), set([reps, 6])], [set([reps, 6]), set([reps, 8])])).toBe(false);
  });
});

describe('listUnsupportedMeasures', () => {
  it('оставляет меры без поля по порядку', () => {
    expect(listUnsupportedMeasures([time, weight, amplitude, reps])).toEqual([time, amplitude]);
    expect(listUnsupportedMeasures([weight, reps])).toEqual([]);
    expect(listUnsupportedMeasures([])).toEqual([]);
  });
});

describe('toDraftValues, parseDraftValue, toSetValueInputs', () => {
  it('переводят значения в строки по id меры', () => {
    expect(toDraftValues(set([weight, 80.5], [reps, null], [time, 60]).values)).toEqual({
      weight: '80.5',
      reps: '',
      time: '60'
    });
    expect(toDraftValues([])).toEqual({});
  });

  it.each([
    ['', null],
    ['  ', null],
    ['0', 0],
    [' 80.5 ', 80.5],
    ['-1', -1],
    ['абв', Number.NaN]
  ])('текст %j — %s', (text, value) => {
    expect(parseDraftValue(text)).toBe(value);
  });

  it('возвращают значения в порядке мер: лишние отброшены, недостающие и пустые — null', () => {
    expect(toSetValueInputs([reps, weight, time], { weight: ' 80.5 ', time: '', distance: '100' })).toEqual([
      { measureId: 'reps', value: null },
      { measureId: 'weight', value: 80.5 },
      { measureId: 'time', value: null }
    ]);
  });

  it('перевод туда и обратно не меняет значения', () => {
    const { values } = set([weight, 0], [reps, 8], [amplitude, 45.5], [time, null]);
    expect(toSetValueInputs([weight, reps, amplitude, time], toDraftValues(values))).toEqual(
      values.map(({ measure, value }) => ({ measureId: measure.id, value }))
    );
  });
});

describe('isMeasure, isSetValue, isDraftValues', () => {
  it('узнают меру и её значение', () => {
    expect(isMeasure(weight)).toBe(true);
    expect(isMeasure(hold)).toBe(true);
    expect(isSetValue({ measure: reps, value: 8 })).toBe(true);
    expect(isSetValue({ measure: reps, value: null })).toBe(true);
  });

  it.each([
    null,
    'weight',
    {},
    { ...weight, id: 1 },
    { ...weight, name: undefined },
    { ...weight, unit: 5 },
    { ...weight, kind: 'text' }
  ])('%j — не мера', value => {
    expect(isMeasure(value)).toBe(false);
    expect(isSetValue({ measure: value, value: 8 })).toBe(false);
  });

  it.each([null, 8, {}, { measure: reps }, { measure: reps, value: '8' }])('%j — не значение меры', value => {
    expect(isSetValue(value)).toBe(false);
  });

  it('узнают значения формы', () => {
    expect(isDraftValues({})).toBe(true);
    expect(isDraftValues({ reps: '8', time: '' })).toBe(true);
    for (const value of [null, undefined, 'reps', [], ['8'], { reps: 8 }, { reps: null }]) {
      expect(isDraftValues(value)).toBe(false);
    }
  });
});

describe('listFieldMeasures', () => {
  it('меры с полем — сначала повторы, затем вес, остальных нет', () => {
    expect(listFieldMeasures([time, weight, amplitude, reps])).toEqual([reps, weight]);
    expect(listFieldMeasures([weight, time])).toEqual([weight]);
    expect(listFieldMeasures([time, amplitude])).toEqual([]);
  });
});

describe('describeInvalidValue', () => {
  it.each([
    [reps, 'Повторы для «Присед» должны быть положительным целым числом'],
    [weight, 'Вес для «Присед» должен быть неотрицательным числом'],
    [time, '«Время» для «Присед» пока не вводится'],
    [amplitude, '«Амплитуда» для «Присед» пока не вводится']
  ])('$name', (measure, expected) => {
    expect(describeInvalidValue(measure, 'Присед')).toBe(expected);
  });
});
