import { describe, expect, it } from 'vitest';

import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import { formatDraftSetText, formatSetsText, formatSetText } from './setTexts.utils.ts';
import { distance, reps, speed, time, weight, weightRepsDraft, weightRepsValues } from './setValues.fixtures.ts';
import type { DraftValues, SetValue } from './setValues.models.ts';

const amplitude: Measure = { id: 'custom-1', name: 'Амплитуда', unit: 'см', kind: 'decimal' };
const slope: Measure = { id: 'custom-2', name: 'Наклон', kind: 'integer' };
const hold: Measure = { id: 'custom-3', name: 'Удержание', kind: 'time' };

function one(measure: Measure, value: number | null): SetValue {
  return { measure, value };
}

function toSets(...sets: readonly (readonly SetValue[])[]): { readonly values: readonly SetValue[] }[] {
  return sets.map(values => ({ values }));
}

describe('formatSetText', () => {
  it.each<[string, readonly SetValue[], string]>([
    ['вес и повторы', weightRepsValues(8, 80.5), '80.5 кг × 8'],
    ['повторы раньше веса', [one(reps, 5), one(weight, 100)], '5 × 100 кг'],
    ['вес 0', weightRepsValues(15, 0), '0 кг × 15'],
    ['вес пуст', weightRepsValues(8, null), '— кг × 8'],
    ['повторы пусты', weightRepsValues(null, 80.5), '80.5 кг × —'],
    ['вес и повторы пусты', weightRepsValues(null, null), '— кг × —'],
    ['повторы раньше пустого веса', [one(reps, 8), one(weight, null)], '8 × — кг'],
    ['только вес', [one(weight, 10)], '10 кг'],
    ['только повторы', [one(reps, 15)], '15 повт.'],
    ['только время', [one(time, 90)], '1:30'],
    ['только дистанция', [one(distance, 1500.5)], '1500.5 м'],
    ['только скорость', [one(speed, 9.5)], '9.5 км/ч'],
    ['своя с единицей', [one(amplitude, 45)], 'Амплитуда 45 см'],
    ['своя без единицы', [one(slope, 3)], 'Наклон 3'],
    ['своя вида «время»', [one(hold, 90)], 'Удержание 1:30'],
    ['пустой вес', [one(weight, null)], '— кг'],
    ['пустые повторы', [one(reps, null)], '— повт.'],
    ['пустое время', [one(time, null)], 'Время —'],
    ['пустая дистанция', [one(distance, null)], '— м'],
    ['пустая скорость', [one(speed, null)], '— км/ч'],
    ['пустая своя с единицей', [one(amplitude, null)], 'Амплитуда — см'],
    ['пустая своя без единицы', [one(slope, null)], 'Наклон —'],
    ['пустая своя вида «время»', [one(hold, null)], 'Удержание —'],
    ['вес и время', [one(weight, 10), one(time, 60)], '10 кг · 1:00'],
    ['повторы и время', [one(reps, 8), one(time, 60)], '8 повт. · 1:00'],
    ['четыре меры', [...weightRepsValues(8, 10), one(time, 90), one(slope, 3)], '10 кг · 8 повт. · 1:30 · Наклон 3'],
    [
      'четыре меры в другом порядке',
      [one(amplitude, 45), one(time, 90), one(reps, 8), one(weight, 10)],
      'Амплитуда 45 см · 1:30 · 8 повт. · 10 кг'
    ],
    [
      'пустые среди заполненных',
      [...weightRepsValues(null, 10), one(time, null), one(amplitude, null)],
      '10 кг · — повт. · Время — · Амплитуда — см'
    ],
    ['подход без мер', [], '—']
  ])('%s', (_name, values, expected) => {
    expect(formatSetText(values)).toBe(expected);
  });
});

describe('formatSetsText', () => {
  const light = weightRepsValues(8, 80);
  const heavy = weightRepsValues(6, 85);

  it('без подходов — прочерк', () => {
    expect(formatSetsText([])).toBe('—');
  });

  it('один подход — без числа подходов', () => {
    expect(formatSetsText(toSets(light))).toBe('80 кг × 8');
  });

  it('разные подходы — по порядку через запятую', () => {
    expect(formatSetsText(toSets(light, heavy))).toBe('80 кг × 8, 85 кг × 6');
  });

  it('одинаковые подряд — один раз с их числом', () => {
    expect(formatSetsText(toSets(light, light, heavy))).toBe('80 кг × 8 (2 подхода), 85 кг × 6');
    expect(formatSetsText(toSets(light, light, light, light, light))).toBe('80 кг × 8 (5 подходов)');
  });

  it('одинаковые не подряд в группу не собираются', () => {
    expect(formatSetsText(toSets(light, heavy, light))).toBe('80 кг × 8, 85 кг × 6, 80 кг × 8');
  });

  it('группы подходов с другими мерами', () => {
    expect(formatSetsText(toSets([one(time, 60)], [one(time, 60)], [one(time, 45)]))).toBe('1:00 (2 подхода), 0:45');
    const swing = [...weightRepsValues(8, 10), one(time, 90), one(slope, 3)];
    expect(formatSetsText(toSets(swing, swing, [...weightRepsValues(8, 12), one(time, 60), one(slope, 3)]))).toBe(
      '10 кг · 8 повт. · 1:30 · Наклон 3 (2 подхода), 12 кг · 8 повт. · 1:00 · Наклон 3'
    );
  });

  it('пустой вес и вес 0 — разные подходы', () => {
    expect(formatSetsText(toSets(weightRepsValues(15, null), weightRepsValues(15, 0)))).toBe('— кг × 15, 0 кг × 15');
  });

  it('пустые подходы тоже собираются в группу', () => {
    expect(formatSetsText(toSets([one(time, null)], [one(time, null)]))).toBe('Время — (2 подхода)');
  });
});

describe('formatDraftSetText', () => {
  it.each<[string, readonly Measure[], DraftValues, string]>([
    ['вес и повторы', [weight, reps], weightRepsDraft('8', '80.5'), '80.5 кг × 8'],
    ['порядок — по мерам, а не по значениям', [reps, weight], weightRepsDraft('8', '80.5'), '8 × 80.5 кг'],
    ['ничего не введено', [weight, reps], weightRepsDraft('', ''), '— кг × —'],
    ['одни пробелы — пусто', [reps], { reps: '  ' }, '— повт.'],
    ['значения меры нет', [time], {}, 'Время —'],
    ['значение чужой меры не показано', [reps], weightRepsDraft('15', '0'), '15 повт.'],
    ['верное время цифрами', [time], { time: '90' }, '1:30'],
    ['неверное время — как введено', [time], { time: '1:75' }, '1:75'],
    ['некорректные повторы — как введены', [weight, reps], weightRepsDraft('-1', 'абв'), 'абв кг × -1'],
    [
      'четыре меры',
      [weight, reps, hold, amplitude],
      { ...weightRepsDraft('8', '10'), [hold.id]: '130', [amplitude.id]: '' },
      '10 кг · 8 повт. · Удержание 1:30 · Амплитуда — см'
    ],
    ['подход без мер', [], weightRepsDraft('8', '80'), '—']
  ])('%s', (_name, measures, values, expected) => {
    expect(formatDraftSetText(measures, values)).toBe(expected);
  });
});
