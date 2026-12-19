import { describe, expect, it } from 'vitest';

import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import {
  distance,
  reps,
  speed,
  time,
  weight,
  weightRepsDraft,
  weightRepsValues
} from '../setValues/setValues.fixtures.ts';
import type { SetValue } from '../setValues/setValues.models.ts';
import type { WorkoutSessionSetStatus, WorkoutSetMark } from './workoutSessions.models.ts';
import {
  countPendingSets,
  describeFilledValues,
  describeValues,
  formatTargetText,
  isExercisePlanClosed,
  isUnmarkedExercise,
  skipPendingSets
} from './workoutSets.utils.ts';

const target = { values: weightRepsValues(8, 80) };

function planned(status: WorkoutSessionSetStatus): WorkoutSetMark & { readonly id: string } {
  return { id: `planned-${status}`, status, target };
}

function added(): WorkoutSetMark & { readonly id: string } {
  return { id: 'added', status: 'done', target: null };
}

describe('skipPendingSets', () => {
  it('переводит неотмеченные подходы в пропущенные, остальные не меняет', () => {
    expect(skipPendingSets([planned('pending'), planned('done'), planned('skipped'), added()])).toEqual([
      { id: 'planned-pending', status: 'skipped', target },
      { id: 'planned-done', status: 'done', target },
      { id: 'planned-skipped', status: 'skipped', target },
      { id: 'added', status: 'done', target: null }
    ]);
  });

  it('сохраняет остальные поля подхода', () => {
    expect(skipPendingSets([{ values: weightRepsDraft('10', '82.5'), status: 'pending' as const }])).toEqual([
      { values: weightRepsDraft('10', '82.5'), status: 'skipped' }
    ]);
  });

  it('все пропущены — список без изменений', () => {
    const sets = [planned('skipped'), planned('skipped')];

    expect(skipPendingSets(sets)).toEqual(sets);
  });

  it('пустой список — пустой список', () => {
    expect(skipPendingSets([])).toEqual([]);
  });
});

describe('isExercisePlanClosed', () => {
  it('закрыт, когда все подходы с целью выполнены или пропущены', () => {
    expect(isExercisePlanClosed([planned('done'), planned('skipped')])).toBe(true);
  });

  it('закрыт при добавленных подходах без цели', () => {
    expect(isExercisePlanClosed([planned('done'), added()])).toBe(true);
  });

  it('все пропущены — закрыт', () => {
    expect(isExercisePlanClosed([planned('skipped'), planned('skipped')])).toBe(true);
  });

  it('неотмеченный подход держит упражнение открытым', () => {
    expect(isExercisePlanClosed([planned('done'), planned('pending')])).toBe(false);
    expect(isExercisePlanClosed([planned('pending'), added()])).toBe(false);
  });

  it('упражнение без подходов с целью не закрывается', () => {
    expect(isExercisePlanClosed([added(), added()])).toBe(false);
  });

  it('пустой список — не закрыт', () => {
    expect(isExercisePlanClosed([])).toBe(false);
  });
});

describe('isUnmarkedExercise', () => {
  it('неотмеченные подходы без выполненных — не отмечено', () => {
    expect(isUnmarkedExercise([planned('pending')])).toBe(true);
    expect(isUnmarkedExercise([planned('pending'), planned('pending')])).toBe(true);
  });

  it('часть подходов пропущена, часть не отмечена, выполненных нет — не отмечено', () => {
    expect(isUnmarkedExercise([planned('skipped'), planned('pending')])).toBe(true);
    expect(isUnmarkedExercise([planned('pending'), planned('skipped')])).toBe(true);
  });

  it('есть выполненный подход — отмечено', () => {
    expect(isUnmarkedExercise([planned('done'), planned('pending')])).toBe(false);
    expect(isUnmarkedExercise([planned('pending'), added()])).toBe(false);
    expect(isUnmarkedExercise([planned('pending'), planned('skipped'), planned('done')])).toBe(false);
  });

  it('без неотмеченных подходов — отмечено', () => {
    expect(isUnmarkedExercise([planned('skipped'), planned('skipped')])).toBe(false);
    expect(isUnmarkedExercise([planned('done')])).toBe(false);
    expect(isUnmarkedExercise([planned('done'), planned('skipped')])).toBe(false);
  });

  it('пустой список — отмечено', () => {
    expect(isUnmarkedExercise([])).toBe(false);
  });
});

describe('countPendingSets', () => {
  it('считает неотмеченные подходы по всем упражнениям', () => {
    expect(
      countPendingSets([
        { sets: [planned('pending'), planned('done'), planned('pending')] },
        { sets: [planned('skipped'), added()] },
        { sets: [planned('pending')] }
      ])
    ).toBe(3);
  });

  it('без неотмеченных подходов — 0', () => {
    expect(countPendingSets([{ sets: [planned('done'), planned('skipped'), added()] }])).toBe(0);
  });

  it('упражнение без подходов и пустой список — 0', () => {
    expect(countPendingSets([{ sets: [] }])).toBe(0);
    expect(countPendingSets([])).toBe(0);
  });
});

describe('formatTargetText', () => {
  const amplitude: Measure = { id: 'custom-1', name: 'Амплитуда', unit: 'см', kind: 'decimal' };
  const slope: Measure = { id: 'custom-2', name: 'Наклон', kind: 'integer' };
  const hold: Measure = { id: 'custom-3', name: 'Удержание', kind: 'time' };
  const one = (measure: Measure, value: number | null): SetValue => ({ measure, value });

  it.each<[string, readonly SetValue[], string]>([
    ['вес и повторы', weightRepsValues(8, 80.5), '8 × 80.5 кг'],
    ['повторы и вес', [one(reps, 8), one(weight, 80.5)], '8 × 80.5 кг'],
    ['нулевой вес', weightRepsValues(8, 0), '8 × 0 кг'],
    ['вес не задан', weightRepsValues(15, null), '15 × — кг'],
    ['повторы не заданы', weightRepsValues(null, 80), '— × 80 кг'],
    ['ни вес, ни повторы не заданы', weightRepsValues(null, null), '— × — кг'],
    ['только вес', [one(weight, 10)], '10 кг'],
    ['только повторы', [one(reps, 15)], '15 повт.'],
    ['только время', [one(time, 90)], '1:30'],
    ['только дистанция', [one(distance, 1500.5)], '1500.5 м'],
    ['только скорость', [one(speed, 9.5)], '9.5 км/ч'],
    ['своя с единицей', [one(amplitude, 45)], 'Амплитуда 45 см'],
    ['своя без единицы', [one(slope, 3)], 'Наклон 3'],
    ['своя вида «время»', [one(hold, 90)], 'Удержание 1:30'],
    [
      'четыре меры по порядку',
      [...weightRepsValues(8, 10), one(time, 90), one(amplitude, 45)],
      '10 кг · 8 повт. · 1:30 · Амплитуда 45 см'
    ],
    ['другой порядок мер', [one(time, 90), one(reps, 8), one(weight, 10)], '1:30 · 8 повт. · 10 кг'],
    ['вес и время', [one(weight, 10), one(time, 60)], '10 кг · 1:00'],
    ['пустая единственная', [one(time, null)], '—'],
    ['пустая своя', [one(amplitude, null)], '—'],
    ['пустые среди заполненных', [one(weight, null), one(reps, 8), one(time, null)], '— · 8 повт. · —'],
    ['нет мер', [], '—']
  ])('%s', (_name, values, expected) => {
    expect(formatTargetText(values)).toBe(expected);
  });
});

describe('describeValues и describeFilledValues', () => {
  it.each([
    ['повторы и вес', weightRepsDraft('8', '80.5'), ['8 повт.', '80.5 кг'], ['8 повт.', '80.5 кг']],
    ['вес не введён', weightRepsDraft('15', ''), ['15 повт.', '— кг'], ['15 повт.']],
    ['ничего не введено', weightRepsDraft('', ''), ['— повт.', '— кг'], ['—']],
    ['только повторы', { reps: '15' }, ['15 повт.'], ['15 повт.']],
    ['только вес', { weight: '0' }, ['0 кг'], ['0 кг']],
    ['только время', { time: '1:00' }, [], ['—']]
  ])('%s', (_name, values, all, filled) => {
    expect(describeValues(values)).toEqual(all);
    expect(describeFilledValues(values)).toEqual(filled);
  });
});
