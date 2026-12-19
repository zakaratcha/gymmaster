import { describe, expect, it } from 'vitest';

import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import { distance, reps, speed, time, weight } from './setValues.fixtures.ts';
import type { SetValue } from './setValues.models.ts';
import { isDraftValues, isMeasure, isSetValue } from './setValues.typeguards.ts';
import {
  alignSetValues,
  areSetsEqual,
  describeMeasureValue,
  describeValueHint,
  findUnfilledMeasures,
  formatTime,
  isMeasureValueValid,
  normalizeDraftValue,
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

describe('formatTime', () => {
  it.each([
    [0, '0:00'],
    [1, '0:01'],
    [59, '0:59'],
    [60, '1:00'],
    [90, '1:30'],
    [600, '10:00'],
    [3599, '59:59'],
    [6000, '100:00']
  ])('%i — %s', (seconds, text) => {
    expect(formatTime(seconds)).toBe(text);
  });
});

describe('toDraftValues', () => {
  it('переводит значения в текст полей по id меры: пустое — пустая строка, время — «м:сс»', () => {
    expect(toDraftValues(set([weight, 80.5], [reps, null], [time, 60], [hold, 6000]).values)).toEqual({
      weight: '80.5',
      reps: '',
      time: '1:00',
      'custom-3': '100:00'
    });
    expect(toDraftValues(set([weight, 0], [time, null]).values)).toEqual({ weight: '0', time: '' });
    expect(toDraftValues([])).toEqual({});
  });
});

describe('parseDraftValue', () => {
  it.each([
    ['', null],
    ['  ', null],
    ['0', 0],
    [' 80.5 ', 80.5],
    ['-1', -1],
    ['абв', Number.NaN],
    ['1:30', Number.NaN]
  ])('число %j — %s', (text, value) => {
    for (const measure of [weight, reps, distance, amplitude, jumps]) {
      expect(parseDraftValue(measure, text)).toBe(value);
    }
  });

  it.each([
    ['', null],
    ['  ', null],
    ['0', 0],
    ['00', 0],
    ['000', 0],
    ['0:00', 0],
    ['5', 5],
    ['45', 45],
    ['59', 59],
    ['60', 60],
    ['90', 90],
    ['99', 99],
    ['0:59', 59],
    ['1:00', 60],
    ['1:30', 90],
    ['01:30', 90],
    [' 1:30 ', 90],
    ['130', 90],
    ['0130', 90],
    ['159', 119],
    ['10:00', 600],
    ['75:00', 4500],
    ['100:00', 6000],
    ['10000', 6000]
  ])('время %j — %s', (text, value) => {
    expect(parseDraftValue(time, text)).toBe(value);
    expect(parseDraftValue(hold, text)).toBe(value);
  });

  it.each([
    '1:5',
    '1:75',
    '59:60',
    '175',
    '160',
    'абв',
    '1:',
    ':30',
    '1:300',
    '1:30:00',
    '1 30',
    '1: 30',
    '-1',
    '-1:30',
    '1.5',
    '1,30',
    '1e2',
    '30с'
  ])('время %j записано неверно', text => {
    expect(parseDraftValue(time, text)).toBeNaN();
    expect(parseDraftValue(hold, text)).toBeNaN();
  });
});

describe('normalizeDraftValue', () => {
  it.each([
    ['45', '0:45'],
    ['90', '1:30'],
    ['130', '1:30'],
    ['0130', '1:30'],
    ['01:30', '1:30'],
    [' 1:30 ', '1:30'],
    ['0:59', '0:59'],
    ['10000', '100:00'],
    ['75:00', '75:00']
  ])('верное время %j — %j', (text, normalized) => {
    expect(normalizeDraftValue(time, text)).toBe(normalized);
    expect(normalizeDraftValue(hold, text)).toBe(normalized);
  });

  it.each(['', '  ', '0', '0:00', '1:5', '1:75', '59:60', '175', 'абв'])(
    'пустое и неверное время %j — как есть',
    text => {
      expect(normalizeDraftValue(time, text)).toBe(text);
    }
  );

  it.each([weight, reps, distance, amplitude, jumps])('у меры $name текст не меняется', measure => {
    for (const text of ['', '90', '130', ' 80.5 ', '08', '-1', 'абв']) {
      expect(normalizeDraftValue(measure, text)).toBe(text);
    }
  });
});

describe('toSetValueInputs', () => {
  it('значения в порядке мер: лишние отброшены, недостающие и пустые — null', () => {
    expect(toSetValueInputs([reps, weight, time], { weight: ' 80.5 ', time: '', distance: '100' })).toEqual([
      { measureId: 'reps', value: null },
      { measureId: 'weight', value: 80.5 },
      { measureId: 'time', value: null }
    ]);
    expect(toSetValueInputs([], { weight: '80' })).toEqual([]);
  });

  it('время уходит секундами, разная запись — одно значение', () => {
    for (const text of ['90', '130', '1:30', '01:30']) {
      expect(toSetValueInputs([time, hold], { time: text, 'custom-3': text })).toEqual([
        { measureId: 'time', value: 90 },
        { measureId: 'custom-3', value: 90 }
      ]);
    }
  });

  it('перевод в текст полей и обратно не меняет значения', () => {
    const { values } = set([weight, 0], [reps, 8], [amplitude, 45.5], [time, null], [hold, 6000]);
    expect(toSetValueInputs([weight, reps, amplitude, time, hold], toDraftValues(values))).toEqual(
      values.map(({ measure, value }) => ({ measureId: measure.id, value }))
    );
  });
});

describe('describeValueHint', () => {
  it.each<[Measure, string]>([
    [weight, 'Вес — число не меньше 0'],
    [reps, 'Повторы — целое число больше 0'],
    [distance, 'Дистанция — число больше 0'],
    [speed, 'Скорость — число больше 0'],
    [amplitude, 'Амплитуда — число больше 0'],
    [jumps, 'Прыжки — целое число больше 0']
  ])('$name', (measure, hint) => {
    for (const value of [null, 0, -1, Number.NaN]) {
      expect(describeValueHint(measure, value)).toBe(hint);
    }
  });

  it.each([time, hold])('$name: пустое и нулевое — «больше 0:00», неверная запись — формат', measure => {
    expect(describeValueHint(measure, null)).toBe(`${measure.name} — больше 0:00`);
    expect(describeValueHint(measure, 0)).toBe(`${measure.name} — больше 0:00`);
    expect(describeValueHint(measure, Number.NaN)).toBe(`${measure.name} — мм:сс, секунды от 00 до 59`);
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
