import { describe, expect, it } from 'vitest';

import type { PlannedWorkout } from '../plans/plans.models.ts';
import {
  COMPLETION_SUMMARY_UNITS,
  type CompletionSummaryInput,
  type CompletionSummarySet,
  type CompletionSummaryUnit
} from './completionSummary.models.ts';
import { buildCompletionSummary } from './completionSummary.utils.ts';
import type { WorkoutSessionSetStatus } from './workoutSessions.models.ts';

const startedAt = '2026-05-07T10:00:00.000Z';
const startedAtMs = Date.parse(startedAt);

const elephant: CompletionSummaryUnit = { massKg: 5000, one: 'слон', few: 'слона', many: 'слонов' };
const whale: CompletionSummaryUnit = { massKg: 100_000, one: 'кит', few: 'кита', many: 'китов' };
const cat: CompletionSummaryUnit = { massKg: 4.5, one: 'кот', few: 'кота', many: 'котов' };

function sets(count: number, reps = 1, weightKg = 1, status: WorkoutSessionSetStatus = 'done'): CompletionSummarySet[] {
  return Array.from({ length: count }, () => ({ reps, weightKg, status }));
}

function done(reps: number, weightKg: number): CompletionSummarySet {
  return { reps, weightKg, status: 'done' };
}

function createPlan(exercises: PlannedWorkout['exercises']): PlannedWorkout {
  return { id: 'plan-1', clientId: 'client-1', plannedDate: '2099-12-31', splitTag: 'ноги', exercises };
}

function build(overrides: Partial<CompletionSummaryInput> = {}): ReturnType<typeof buildCompletionSummary> {
  return buildCompletionSummary({
    startedAt,
    now: startedAtMs,
    plan: null,
    exercises: [],
    units: [elephant],
    random: 0,
    ...overrides
  });
}

function planCompletion(plan: PlannedWorkout | null, exercises: CompletionSummaryInput['exercises']): string {
  return build({ plan, exercises }).planCompletion;
}

function phraseFor(volumeKg: number, units: readonly CompletionSummaryUnit[] = [elephant], random = 0) {
  return build({ exercises: [{ exerciseId: 'squat', sets: [done(1, volumeKg)] }], units, random }).phrase;
}

describe('buildCompletionSummary: выполнение плана', () => {
  const squatPlan = createPlan([{ exerciseId: 'squat', exerciseName: 'Присед', sets: sets(2), restSeconds: null }]);

  it('без плана — «нет плана»', () => {
    expect(planCompletion(null, [{ exerciseId: 'squat', sets: sets(2) }])).toBe('нет плана');
  });

  it('план без подходов — «нет плана»', () => {
    expect(planCompletion(createPlan([]), [])).toBe('нет плана');
    expect(
      planCompletion(createPlan([{ exerciseId: 'squat', exerciseName: 'Присед', sets: [], restSeconds: null }]), [
        { exerciseId: 'squat', sets: sets(1) }
      ])
    ).toBe('нет плана');
  });

  it('все подходы плана — 100%', () => {
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: sets(2) }])).toBe('100%');
  });

  it('удалённый подход уменьшает процент', () => {
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: sets(1) }])).toBe('50%');
    expect(planCompletion(squatPlan, [])).toBe('0%');
  });

  it('подходы сверх плана процент не увеличивают', () => {
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: sets(5) }])).toBe('100%');
  });

  it('упражнение вне плана процент не увеличивает', () => {
    expect(
      planCompletion(squatPlan, [
        { exerciseId: 'squat', sets: sets(1) },
        { exerciseId: 'bench', sets: sets(3) }
      ])
    ).toBe('50%');
  });

  it('повтор exerciseId в плане и факте суммируется по упражнению', () => {
    const repeatedPlan = createPlan([
      { exerciseId: 'squat', exerciseName: 'Присед', sets: sets(1), restSeconds: null },
      { exerciseId: 'bench', exerciseName: 'Жим', sets: sets(2), restSeconds: null },
      { exerciseId: 'squat', exerciseName: 'Присед', sets: sets(1), restSeconds: null }
    ]);

    expect(planCompletion(repeatedPlan, [{ exerciseId: 'squat', sets: sets(1) }])).toBe('25%');
    expect(
      planCompletion(repeatedPlan, [
        { exerciseId: 'squat', sets: sets(1) },
        { exerciseId: 'squat', sets: sets(3) }
      ])
    ).toBe('50%');
  });

  it('пропущенные и неотмеченные подходы процент не увеличивают', () => {
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: [...sets(1), ...sets(1, 1, 1, 'skipped')] }])).toBe(
      '50%'
    );
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: [...sets(1), ...sets(1, 1, 1, 'pending')] }])).toBe(
      '50%'
    );
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: sets(2, 1, 1, 'pending') }])).toBe('0%');
  });

  it('выполненные подходы сверх плана ограничены числом подходов плана при пропущенных', () => {
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: [...sets(2, 1, 1, 'skipped'), ...sets(3)] }])).toBe(
      '100%'
    );
  });

  it('округляет процент до целого', () => {
    const threeSetPlan = createPlan([
      { exerciseId: 'squat', exerciseName: 'Присед', sets: sets(3), restSeconds: null }
    ]);

    expect(planCompletion(threeSetPlan, [{ exerciseId: 'squat', sets: sets(1) }])).toBe('33%');
    expect(planCompletion(threeSetPlan, [{ exerciseId: 'squat', sets: sets(2) }])).toBe('67%');
  });
});

describe('buildCompletionSummary: объём', () => {
  it('складывает повторы × кг по всем подходам и упражнениям', () => {
    expect(
      build({
        exercises: [
          {
            exerciseId: 'squat',
            sets: [done(8, 80.5), done(10, 82.5)]
          },
          { exerciseId: 'bench', sets: [done(2, 0.25)] }
        ]
      }).volume
    ).toBe('1469.5 кг');
  });

  it('считает только выполненные подходы', () => {
    expect(
      build({
        exercises: [
          {
            exerciseId: 'squat',
            sets: [
              done(8, 80.5),
              { reps: 10, weightKg: 82.5, status: 'pending' },
              { reps: 6, weightKg: 90, status: 'skipped' }
            ]
          }
        ]
      }).volume
    ).toBe('644 кг');
  });

  it('без выполненных подходов — «0 кг» и без фразы', () => {
    const summary = build({ exercises: [{ exerciseId: 'squat', sets: sets(2, 8, 80, 'pending') }] });

    expect(summary.volume).toBe('0 кг');
    expect(summary.phrase).toBeUndefined();
  });

  it('без подходов — «0 кг»', () => {
    expect(build().volume).toBe('0 кг');
  });
});

describe('buildCompletionSummary: неотмеченные подходы', () => {
  it('без неотмеченных подходов сообщения нет', () => {
    expect(build().unmarked).toBeUndefined();
    expect(
      build({
        exercises: [{ exerciseId: 'squat', sets: [...sets(1), ...sets(1, 1, 1, 'skipped')] }]
      }).unmarked
    ).toBeUndefined();
  });

  it('считает неотмеченные подходы по всем упражнениям', () => {
    expect(
      build({
        exercises: [
          { exerciseId: 'squat', sets: [...sets(1), ...sets(1, 1, 1, 'pending')] },
          { exerciseId: 'bench', sets: sets(1, 1, 1, 'pending') }
        ]
      }).unmarked
    ).toBe('Не отмечено подходов: 2 — после завершения они не войдут в факт');
  });
});

describe('buildCompletionSummary: длительность', () => {
  it.each([
    [0, '00:00'],
    [307, '05:07'],
    [3599, '59:59'],
    [3600, '1 ч 00 мин'],
    [7500, '2 ч 05 мин']
  ])('%i с — %s', (seconds, expected) => {
    expect(build({ now: startedAtMs + seconds * 1000 }).duration).toBe(expected);
  });

  it('отбрасывает доли секунды', () => {
    expect(build({ now: startedAtMs + 59_999 }).duration).toBe('00:59');
  });

  it('отрицательная длительность — «00:00»', () => {
    expect(build({ now: startedAtMs - 90_000 }).duration).toBe('00:00');
  });
});

describe('buildCompletionSummary: шуточная фраза', () => {
  it('при нулевом объёме фразы нет', () => {
    expect(build().phrase).toBeUndefined();
    expect(phraseFor(0)).toBeUndefined();
  });

  it('при дробном N единица в форме few', () => {
    expect(phraseFor(4000)).toBe('Это как 0,8 слона');
    expect(phraseFor(12_500)).toBe('Это как 2,5 слона');
  });

  it.each([
    [5000, 'Это как 1 слон'],
    [10_000, 'Это как 2 слона'],
    [25_000, 'Это как 5 слонов'],
    [105_000, 'Это как 21 слон']
  ])('при целом N %i кг — «%s»', (volumeKg, expected) => {
    expect(phraseFor(volumeKg)).toBe(expected);
  });

  it('N с нулевой дробной частью показывается целым', () => {
    expect(phraseFor(5010)).toBe('Это как 1 слон');
  });

  it('выбирает единицу по random', () => {
    const units = [elephant, cat];

    expect(phraseFor(9000, units, 0)).toBe('Это как 1,8 слона');
    expect(phraseFor(9000, units, 0.999)).toBe('Это как 2000 котов');
  });

  it('выбирает только среди единиц с N ≥ 0,1', () => {
    expect(phraseFor(100, [whale, elephant, cat], 0)).toBe('Это как 22,2 кота');
    expect(phraseFor(500, [elephant, cat], 0)).toBe('Это как 0,1 слона');
  });

  it('без подходящих единиц берёт самую лёгкую', () => {
    expect(phraseFor(200, [whale, elephant], 0.5)).toBe('Это как 0 слонов');
  });

  it('без единиц фразы нет', () => {
    expect(phraseFor(200, [])).toBeUndefined();
  });
});

describe('COMPLETION_SUMMARY_UNITS', () => {
  it('содержит не меньше 50 единиц', () => {
    expect(COMPLETION_SUMMARY_UNITS.length).toBeGreaterThanOrEqual(50);
  });

  it('у каждой единицы положительная масса и три непустые формы', () => {
    for (const unit of COMPLETION_SUMMARY_UNITS) {
      expect(unit.massKg).toBeGreaterThan(0);
      expect(unit.one.trim()).not.toBe('');
      expect(unit.few.trim()).not.toBe('');
      expect(unit.many.trim()).not.toBe('');
    }
  });

  it('названия единиц уникальны', () => {
    const names = COMPLETION_SUMMARY_UNITS.map(unit => unit.one);
    expect(new Set(names).size).toBe(names.length);
  });
});
