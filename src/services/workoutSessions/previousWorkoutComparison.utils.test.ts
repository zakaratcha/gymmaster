import { describe, expect, it } from 'vitest';

import { buildPreviousWorkoutComparison } from './previousWorkoutComparison.utils.ts';
import type { WorkoutSession, WorkoutSessionExercise, WorkoutSessionSet } from './workoutSessions.models.ts';

function factSet(reps: number, weightKg: number): WorkoutSessionSet {
  return { id: `set-${reps}-${weightKg}`, reps, weightKg, status: 'done', target: null };
}

function session(id: string, exercises: readonly WorkoutSessionExercise[]): WorkoutSession {
  return {
    id,
    clientId: 'client-1',
    splitTag: 'ноги',
    status: 'completed',
    startedAt: '2026-04-05T10:00:00.000Z',
    completedAt: '2026-04-05T11:00:00.000Z',
    exercises,
    plan: null
  };
}

function exercise(exerciseId: string, exerciseName: string, reps: number, weightKg: number): WorkoutSessionExercise {
  return { exerciseId, exerciseName, sets: [factSet(reps, weightKg)] };
}

describe('buildPreviousWorkoutComparison', () => {
  it('общее упражнение показывает подходы обеих тренировок', () => {
    const comparison = buildPreviousWorkoutComparison(
      session('previous', [exercise('squat', 'Присед', 8, 80)]),
      session('current', [exercise('squat', 'Присед', 8, 82.5)])
    );

    expect(comparison.rows).toEqual([
      {
        exerciseId: 'squat',
        exerciseName: 'Присед',
        previousText: '8×80 кг',
        currentText: '8×82.5 кг',
        previousVolumeKg: 640,
        currentVolumeKg: 660
      }
    ]);
  });

  it('объём вырос на разницу произведений повторов и веса', () => {
    const comparison = buildPreviousWorkoutComparison(
      session('previous', [exercise('squat', 'Присед', 8, 80)]),
      session('current', [exercise('squat', 'Присед', 8, 82.5)])
    );

    expect(comparison.previousVolumeKg).toBe(640);
    expect(comparison.currentVolumeKg).toBe(660);
  });

  it('упражнение только в текущей тренировке получает прочерк в прошлой', () => {
    const comparison = buildPreviousWorkoutComparison(
      session('previous', []),
      session('current', [exercise('row', 'Тяга', 5, 100)])
    );

    expect(comparison.rows).toEqual([
      {
        exerciseId: 'row',
        exerciseName: 'Тяга',
        previousText: '—',
        currentText: '5×100 кг',
        previousVolumeKg: 0,
        currentVolumeKg: 500
      }
    ]);
  });

  it('упражнение только в прошлой тренировке получает прочерк в текущей', () => {
    const comparison = buildPreviousWorkoutComparison(
      session('previous', [exercise('bench', 'Жим', 10, 50)]),
      session('current', [])
    );

    expect(comparison.rows).toEqual([
      {
        exerciseId: 'bench',
        exerciseName: 'Жим',
        previousText: '10×50 кг',
        currentText: '—',
        previousVolumeKg: 500,
        currentVolumeKg: 0
      }
    ]);
  });

  it('точное совпадение имеет приоритет над порядком', () => {
    const comparison = buildPreviousWorkoutComparison(
      session('previous', [exercise('squat', 'Присед', 8, 80), exercise('squat', 'Присед', 5, 90)]),
      session('current', [exercise('squat', 'Присед', 5, 100), exercise('squat', 'Присед', 8, 80)])
    );

    expect(comparison.rows.map(row => [row.previousText, row.currentText])).toEqual([
      ['5×90 кг', '5×100 кг'],
      ['8×80 кг', '8×80 кг']
    ]);
  });

  it('лишнее вхождение без пары показывается отдельной строкой', () => {
    const comparison = buildPreviousWorkoutComparison(
      session('previous', [exercise('squat', 'Присед', 6, 85)]),
      session('current', [exercise('squat', 'Присед', 8, 80), exercise('squat', 'Присед', 6, 85)])
    );

    expect(comparison.rows.map(row => [row.previousText, row.currentText])).toEqual([
      ['—', '8×80 кг'],
      ['6×85 кг', '6×85 кг']
    ]);
  });

  it('упражнения только из прошлой идут в конце', () => {
    const comparison = buildPreviousWorkoutComparison(
      session('previous', [exercise('bench', 'Жим', 10, 50), exercise('squat', 'Присед', 8, 80)]),
      session('current', [exercise('row', 'Тяга', 5, 100), exercise('squat', 'Присед', 8, 82.5)])
    );

    expect(comparison.rows.map(row => row.exerciseName)).toEqual(['Тяга', 'Присед', 'Жим']);
  });

  it('пустые сессии не дают строк и имеют нулевой объём', () => {
    const comparison = buildPreviousWorkoutComparison(session('previous', []), session('current', []));

    expect(comparison.rows).toEqual([]);
    expect(comparison.previousVolumeKg).toBe(0);
    expect(comparison.currentVolumeKg).toBe(0);
  });
});

describe('buildPreviousWorkoutComparison: убранные вхождения повторяющегося упражнения', () => {
  type SetValues = readonly [reps: number, weightKg: number];
  type RowValues = readonly [previousText: string, currentText: string];

  function bench(sets: readonly SetValues[], removedBefore?: number): WorkoutSessionExercise {
    return {
      exerciseId: 'bench',
      exerciseName: 'Жим',
      sets: sets.map(([reps, weightKg]) => factSet(reps, weightKg)),
      ...(removedBefore === undefined ? {} : { removedBefore })
    };
  }

  function buildRows(
    previous: readonly WorkoutSessionExercise[],
    current: readonly WorkoutSessionExercise[]
  ): RowValues[] {
    return buildPreviousWorkoutComparison(session('previous', previous), session('current', current)).rows.map(row => [
      row.previousText,
      row.currentText
    ]);
  }

  /** Строки выполненных вхождений текущей тренировки. */
  function toDoneRows(rows: readonly RowValues[]): RowValues[] {
    return rows.filter(([, currentText]) => currentText !== '—');
  }

  const twoPrevious = [bench([[10, 45]]), bench([[8, 55]])];
  const threePrevious = [...twoPrevious, bench([[6, 65]])];

  type RemovedCase = {
    readonly name: string;
    readonly previous: readonly WorkoutSessionExercise[];
    readonly removed: readonly WorkoutSessionExercise[];
    readonly kept: readonly WorkoutSessionExercise[];
    readonly rows: readonly RowValues[];
  };

  const cases: readonly RemovedCase[] = [
    {
      name: 'убрано первое',
      previous: twoPrevious,
      removed: [bench([[8, 60]], 1)],
      kept: [bench([]), bench([[8, 60]])],
      rows: [
        ['8×55 кг', '8×60 кг'],
        ['10×45 кг', '—']
      ]
    },
    {
      name: 'убрано среднее',
      previous: threePrevious,
      removed: [bench([[10, 50]]), bench([[6, 70]], 1)],
      kept: [bench([[10, 50]]), bench([]), bench([[6, 70]])],
      rows: [
        ['10×45 кг', '10×50 кг'],
        ['6×65 кг', '6×70 кг'],
        ['8×55 кг', '—']
      ]
    },
    {
      name: 'убрано несколько',
      previous: threePrevious,
      removed: [bench([[6, 70]], 2)],
      kept: [bench([]), bench([]), bench([[6, 70]])],
      rows: [
        ['6×65 кг', '6×70 кг'],
        ['10×45 кг', '—'],
        ['8×55 кг', '—']
      ]
    },
    {
      name: 'убранное после пропущенного',
      previous: threePrevious,
      removed: [bench([]), bench([[6, 70]], 1)],
      kept: [bench([]), bench([]), bench([[6, 70]])],
      rows: [
        ['10×45 кг', '—'],
        ['6×65 кг', '6×70 кг'],
        ['8×55 кг', '—']
      ]
    },
    {
      name: 'выполненное точно совпало с чужим вхождением',
      previous: twoPrevious,
      removed: [bench([[10, 45]], 1)],
      kept: [bench([]), bench([[10, 45]])],
      rows: [
        ['10×45 кг', '10×45 кг'],
        ['8×55 кг', '—']
      ]
    },
    {
      name: 'вхождение добавлено сверх прошлой',
      previous: [bench([[10, 45]])],
      removed: [bench([[5, 40]], 1)],
      kept: [bench([]), bench([[5, 40]])],
      rows: [
        ['—', '5×40 кг'],
        ['10×45 кг', '—']
      ]
    }
  ];

  it.each(cases)('$name в текущей: строки после «Удалить»', ({ previous, removed, rows }) => {
    expect(buildRows(previous, removed)).toEqual(rows);
  });

  // Равенство есть, только когда в прошлой тренировке нет пустых и убранных вхождений.
  it.each(cases)('$name в текущей: выполненные вхождения в тех же парах, что при «Оставить»', item => {
    expect(toDoneRows(buildRows(item.previous, item.removed))).toEqual(toDoneRows(buildRows(item.previous, item.kept)));
  });

  it('вхождение напротив убранного в прошлой остаётся без пары', () => {
    expect(buildRows([bench([[8, 55]], 1)], [bench([[10, 50]])])).toEqual([
      ['—', '10×50 кг'],
      ['8×55 кг', '—']
    ]);
  });

  it('места в обеих тренировках: пары по порядку, сами места строк не дают', () => {
    expect(buildRows([bench([[8, 55]], 1)], [bench([[8, 60]], 1)])).toEqual([['8×55 кг', '8×60 кг']]);
    expect(buildRows([bench([[8, 55]], 1), bench([[6, 65]], 1)], [bench([[10, 50]]), bench([[6, 70]], 1)])).toEqual([
      ['—', '10×50 кг'],
      ['6×65 кг', '6×70 кг'],
      ['8×55 кг', '—']
    ]);
  });

  it('место убранного не совпадает точно с вхождением без подходов', () => {
    expect(buildRows([bench([[6, 55]], 1)], [bench([[8, 60]]), bench([])])).toEqual([
      ['—', '8×60 кг'],
      ['6×55 кг', '—']
    ]);
    expect(buildRows([bench([[8, 55]]), bench([])], [bench([[8, 60]], 1)])).toEqual([
      ['—', '8×60 кг'],
      ['8×55 кг', '—']
    ]);
  });

  it('объём считается без мест убранных', () => {
    const comparison = buildPreviousWorkoutComparison(
      session('previous', [bench([[8, 55]], 1)]),
      session('current', [bench([[6, 70]], 2)])
    );

    expect(comparison.previousVolumeKg).toBe(440);
    expect(comparison.currentVolumeKg).toBe(420);
  });
});
