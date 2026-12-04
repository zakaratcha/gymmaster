import { describe, expect, it } from 'vitest';

import { formatPlanRestText, parsePlanRestInput } from './plans.utils.ts';

describe('parsePlanRestInput', () => {
  it('пустое поле и пробелы — без отдыха', () => {
    expect(parsePlanRestInput('')).toEqual({ ok: true, value: null });
    expect(parsePlanRestInput(' '.repeat(3))).toEqual({ ok: true, value: null });
  });

  it.each([
    ['90', 90],
    [' 45 ', 45],
    ['1', 1],
    ['3600', 3600],
    ['1:30', 90],
    [' 1:30 ', 90],
    ['0:01', 1],
    ['01:00', 60],
    ['60:00', 3600]
  ])('«%s» — %i с', (text, seconds) => {
    expect(parsePlanRestInput(text)).toEqual({ ok: true, value: seconds });
  });

  it.each([
    '0',
    '0:00',
    '3601',
    '60:01',
    '1:75',
    '1:60',
    '1:5',
    ':30',
    '1:',
    '-5',
    'abc',
    '1.5',
    '1,5',
    '90 с',
    '1:30:00'
  ])('«%s» — ошибка', text => {
    expect(parsePlanRestInput(text)).toEqual({ ok: false });
  });
});

describe('formatPlanRestText', () => {
  it('выводит отдых в секундах', () => {
    expect(formatPlanRestText(90)).toBe('отдых 90 с');
    expect(formatPlanRestText(1)).toBe('отдых 1 с');
    expect(formatPlanRestText(3600)).toBe('отдых 3600 с');
  });
});
