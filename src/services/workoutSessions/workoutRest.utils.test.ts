import { describe, expect, it } from 'vitest';

import {
  formatRestClock,
  getRestPhase,
  getRestRemainingSeconds,
  resolveRestDuration,
  shouldAutoStartRest
} from './workoutRest.utils.ts';
import type { WorkoutSessionSetStatus, WorkoutSetMark } from './workoutSessions.models.ts';

const target = { reps: 8, weightKg: 80 };

function planned(status: WorkoutSessionSetStatus): WorkoutSetMark {
  return { status, target };
}

function added(status: WorkoutSessionSetStatus): WorkoutSetMark {
  return { status, target: null };
}

describe('resolveRestDuration', () => {
  it('упражнение плана с отдыхом — отдых плана', () => {
    expect(resolveRestDuration({ restSeconds: 120 })).toEqual({ seconds: 120, source: 'plan' });
  });

  it('упражнение плана без отдыха — 90 с по умолчанию', () => {
    expect(resolveRestDuration({ restSeconds: null })).toEqual({ seconds: 90, source: 'default' });
  });

  it('нет упражнения в плане — 90 с по умолчанию', () => {
    expect(resolveRestDuration()).toEqual({ seconds: 90, source: 'default' });
  });
});

describe('getRestPhase', () => {
  const rest = { endsAt: 10_000 };

  it('без записи — idle', () => {
    expect(getRestPhase(undefined, 10_000)).toBe('idle');
  });

  it('до окончания — running', () => {
    expect(getRestPhase(rest, 0)).toBe('running');
    expect(getRestPhase(rest, 9999)).toBe('running');
  });

  it('ровно в момент окончания и после — due', () => {
    expect(getRestPhase(rest, 10_000)).toBe('due');
    expect(getRestPhase(rest, 20_000)).toBe('due');
  });
});

describe('getRestRemainingSeconds', () => {
  it('округляет остаток вверх', () => {
    expect(getRestRemainingSeconds({ endsAt: 89_001 }, 0)).toBe(90);
    expect(getRestRemainingSeconds({ endsAt: 90_000 }, 0)).toBe(90);
    expect(getRestRemainingSeconds({ endsAt: 1 }, 0)).toBe(1);
  });

  it('ноль и отрицательный остаток — 0', () => {
    expect(getRestRemainingSeconds({ endsAt: 1000 }, 1000)).toBe(0);
    expect(getRestRemainingSeconds({ endsAt: 1000 }, 5000)).toBe(0);
  });

  it('без записи — 0', () => {
    expect(getRestRemainingSeconds(undefined, 0)).toBe(0);
  });
});

describe('formatRestClock', () => {
  it.each([
    [0, '0:00'],
    [5, '0:05'],
    [59, '0:59'],
    [60, '1:00'],
    [90, '1:30'],
    [120, '2:00'],
    [3600, '60:00']
  ])('%i с — «%s»', (seconds, text) => {
    expect(formatRestClock(seconds)).toBe(text);
  });
});

describe('shouldAutoStartRest', () => {
  it('остались неотмеченные подходы с целью — запускает', () => {
    expect(shouldAutoStartRest([planned('done'), planned('pending')])).toBe(true);
    expect(shouldAutoStartRest([planned('done'), planned('skipped'), planned('pending'), added('pending')])).toBe(true);
  });

  it('неотмеченные только без цели — не запускает', () => {
    expect(shouldAutoStartRest([planned('done'), added('pending')])).toBe(false);
  });

  it('упражнение закрыто — не запускает', () => {
    expect(shouldAutoStartRest([planned('done'), planned('skipped')])).toBe(false);
    expect(shouldAutoStartRest([])).toBe(false);
  });
});
