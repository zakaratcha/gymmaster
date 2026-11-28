import { describe, expect, it } from 'vitest';

import { collectSplitTagOptions, formatCompletedWorkoutSummary } from './recentWorkouts.utils.ts';
import type { CompletedWorkoutSessionSummary } from './workoutSessions.models.ts';

function createSummary(overrides: Partial<CompletedWorkoutSessionSummary> = {}): CompletedWorkoutSessionSummary {
  return {
    id: 'session-1',
    splitTag: 'ноги',
    completedAt: '2026-05-07T11:00:00.000Z',
    exerciseCount: 2,
    setCount: 3,
    volumeKg: 1780,
    ...overrides
  };
}

describe('collectSplitTagOptions', () => {
  it('возвращает пустой список без тренировок', () => {
    expect(collectSplitTagOptions([])).toEqual([]);
  });

  it('сводит теги в разном регистре и с пробелами в один пункт', () => {
    expect(
      collectSplitTagOptions([
        createSummary({ id: 's-3', splitTag: 'Ноги' }),
        createSummary({ id: 's-2', splitTag: ' НОГИ ' }),
        createSummary({ id: 's-1', splitTag: 'ноги' })
      ])
    ).toEqual(['Ноги']);
  });

  it('берёт написание самой новой тренировки', () => {
    expect(
      collectSplitTagOptions([
        createSummary({ id: 's-2', splitTag: 'ноги' }),
        createSummary({ id: 's-1', splitTag: 'Ноги' })
      ])
    ).toEqual(['ноги']);
  });

  it('сохраняет порядок первого появления тега', () => {
    expect(
      collectSplitTagOptions([
        createSummary({ id: 's-4', splitTag: 'верх' }),
        createSummary({ id: 's-3', splitTag: 'ноги' }),
        createSummary({ id: 's-2', splitTag: 'Верх' }),
        createSummary({ id: 's-1', splitTag: 'спина' })
      ])
    ).toEqual(['верх', 'ноги', 'спина']);
  });
});

describe('formatCompletedWorkoutSummary', () => {
  it('собирает сводку упражнений, подходов и объёма', () => {
    expect(formatCompletedWorkoutSummary(createSummary())).toBe('2 упражнения · 3 подхода · 1780 кг');
  });

  it.each([
    [1, 1, '1 упражнение · 1 подход · 1780 кг'],
    [0, 0, '0 упражнений · 0 подходов · 1780 кг'],
    [5, 5, '5 упражнений · 5 подходов · 1780 кг'],
    [11, 12, '11 упражнений · 12 подходов · 1780 кг'],
    [21, 22, '21 упражнение · 22 подхода · 1780 кг']
  ])('склоняет %i упражнений и %i подходов', (exerciseCount, setCount, expected) => {
    expect(formatCompletedWorkoutSummary(createSummary({ exerciseCount, setCount }))).toBe(expected);
  });

  it('показывает нулевой объём', () => {
    expect(formatCompletedWorkoutSummary(createSummary({ exerciseCount: 1, setCount: 0, volumeKg: 0 }))).toBe(
      '1 упражнение · 0 подходов · 0 кг'
    );
  });

  it('округляет дробный объём до десятых', () => {
    expect(formatCompletedWorkoutSummary(createSummary({ volumeKg: 660.04 }))).toBe(
      '2 упражнения · 3 подхода · 660 кг'
    );
    expect(formatCompletedWorkoutSummary(createSummary({ volumeKg: 1306.25 }))).toBe(
      '2 упражнения · 3 подхода · 1306.3 кг'
    );
  });
});
