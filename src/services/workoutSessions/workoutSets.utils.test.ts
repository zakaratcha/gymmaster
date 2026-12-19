import { describe, expect, it } from 'vitest';

import { weightRepsDraft, weightRepsValues } from '../setValues/setValues.fixtures.ts';
import type { WorkoutSessionSetStatus, WorkoutSetMark } from './workoutSessions.models.ts';
import { countPendingSets, isExercisePlanClosed, isUnmarkedExercise, skipPendingSets } from './workoutSets.utils.ts';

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
