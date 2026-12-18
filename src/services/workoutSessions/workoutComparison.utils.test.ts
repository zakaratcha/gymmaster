import { describe, expect, it } from 'vitest';

import type { PlannedWorkout } from '../plans/plans.models.ts';
import { buildWorkoutComparison, calculateVolumeKg, restoreRemovedExercises } from './workoutComparison.utils.ts';
import type { WorkoutSession, WorkoutSessionExercise, WorkoutSessionSet } from './workoutSessions.models.ts';

function factSet(reps: number, weightKg: number): WorkoutSessionSet {
  return { id: `set-${reps}-${weightKg}`, reps, weightKg, status: 'done', target: null };
}

const plan: PlannedWorkout = {
  id: 'plan-1',
  clientId: 'client-1',
  plannedDate: '2099-12-31',
  splitTag: 'ноги',
  exercises: [
    { exerciseId: 'squat', exerciseName: 'Присед', sets: [{ reps: 8, weightKg: 80 }] },
    { exerciseId: 'bench', exerciseName: 'Жим', sets: [{ reps: 10, weightKg: 50 }] }
  ]
};

const session: WorkoutSession = {
  id: 'session-1',
  clientId: 'client-1',
  plannedWorkoutId: 'plan-1',
  splitTag: 'ноги',
  status: 'completed',
  startedAt: '2026-05-07T10:00:00.000Z',
  completedAt: '2026-05-07T11:00:00.000Z',
  exercises: [{ exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(8, 82.5)] }],
  plan
};

describe('calculateVolumeKg', () => {
  it('складывает объём подходов', () => {
    expect(
      calculateVolumeKg([
        { reps: 8, weightKg: 80 },
        { reps: 10, weightKg: 50 }
      ])
    ).toBe(1140);
  });

  it('считает пустой набор нулём', () => {
    expect(calculateVolumeKg([])).toBe(0);
  });
});

describe('buildWorkoutComparison', () => {
  it('отмечает упражнение, выполненное с другой нагрузкой', () => {
    const comparison = buildWorkoutComparison(plan, session);
    const squat = comparison.rows.find(row => row.exerciseId === 'squat');

    expect(squat?.status).toBe('deviated');
    expect(squat?.planText).toBe('8×80 кг');
    expect(squat?.factText).toBe('8×82.5 кг');
    expect(squat?.planVolumeKg).toBe(640);
    expect(squat?.factVolumeKg).toBe(660);
  });

  it('отмечает упражнение, которого нет в факте', () => {
    const comparison = buildWorkoutComparison(plan, session);
    const bench = comparison.rows.find(row => row.exerciseId === 'bench');

    expect(bench?.status).toBe('not_done');
    expect(bench?.planText).toBe('10×50 кг');
    expect(bench?.factText).toBe('—');
  });

  it('отмечает совпадение, когда подходы те же', () => {
    const comparison = buildWorkoutComparison(plan, {
      ...session,
      exercises: [
        { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(8, 80)] },
        { exerciseId: 'bench', exerciseName: 'Жим', sets: [factSet(10, 50)] }
      ]
    });

    expect(comparison.rows.map(row => row.status)).toEqual(['matched', 'matched']);
  });

  it('отмечает упражнение, которого не было в плане', () => {
    const comparison = buildWorkoutComparison(plan, {
      ...session,
      exercises: [
        { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(8, 82.5)] },
        { exerciseId: 'row', exerciseName: 'Тяга', sets: [factSet(5, 100)] }
      ]
    });

    const row = comparison.rows.find(item => item.exerciseId === 'row');
    expect(row?.status).toBe('extra');
    expect(row?.planText).toBe('—');
    expect(row?.factText).toBe('5×100 кг');
  });

  it('считает сводку по плану и по факту', () => {
    const comparison = buildWorkoutComparison(plan, session);

    expect(comparison.planTotals).toEqual({ exerciseCount: 2, setCount: 2, volumeKg: 1140 });
    expect(comparison.factTotals).toEqual({ exerciseCount: 1, setCount: 1, volumeKg: 660 });
  });

  it('не строит строк без плана', () => {
    const comparison = buildWorkoutComparison(null, session);

    expect(comparison.rows).toEqual([]);
    expect(comparison.planTotals).toEqual({ exerciseCount: 0, setCount: 0, volumeKg: 0 });
  });

  it('сопоставляет план с совпавшим фактом, даже если раньше стоит другое вхождение', () => {
    const comparison = buildWorkoutComparison(
      {
        ...plan,
        exercises: [{ exerciseId: 'squat', exerciseName: 'Присед', sets: [{ reps: 8, weightKg: 80 }] }]
      },
      {
        ...session,
        exercises: [
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(10, 20)] },
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(8, 80)] }
        ]
      }
    );

    expect(comparison.rows.map(row => row.status)).toEqual(['matched', 'extra']);
    expect(comparison.rows.map(row => row.factText)).toEqual(['8×80 кг', '10×20 кг']);
  });

  it('разводит два одинаковых упражнения плана по своим фактам', () => {
    const comparison = buildWorkoutComparison(
      {
        ...plan,
        exercises: [
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [{ reps: 8, weightKg: 60 }] },
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [{ reps: 5, weightKg: 100 }] }
        ]
      },
      {
        ...session,
        exercises: [
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(5, 100)] },
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(8, 60)] }
        ]
      }
    );

    expect(comparison.rows.map(row => row.status)).toEqual(['matched', 'matched']);
    expect(comparison.rows.map(row => row.factText)).toEqual(['8×60 кг', '5×100 кг']);
  });

  it('не отдаёт точное совпадение ранней строке без своей пары', () => {
    const comparison = buildWorkoutComparison(
      {
        ...plan,
        exercises: [
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [{ reps: 8, weightKg: 60 }] },
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [{ reps: 5, weightKg: 100 }] }
        ]
      },
      {
        ...session,
        exercises: [
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(5, 100)] },
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(10, 20)] }
        ]
      }
    );

    expect(comparison.rows.map(row => row.status)).toEqual(['deviated', 'matched']);
    expect(comparison.rows.map(row => row.factText)).toEqual(['10×20 кг', '5×100 кг']);
  });

  it('без точного совпадения берёт первое свободное вхождение того же упражнения', () => {
    const comparison = buildWorkoutComparison(
      {
        ...plan,
        exercises: [
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [{ reps: 8, weightKg: 80 }] },
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [{ reps: 5, weightKg: 100 }] }
        ]
      },
      {
        ...session,
        exercises: [
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(10, 20)] },
          { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(3, 40)] }
        ]
      }
    );

    expect(comparison.rows.map(row => row.status)).toEqual(['deviated', 'deviated']);
    expect(comparison.rows.map(row => row.factText)).toEqual(['10×20 кг', '3×40 кг']);
  });
});

type SetValues = readonly [reps: number, weightKg: number];

function benchFact(sets: readonly SetValues[], removedBefore?: number): WorkoutSessionExercise {
  return {
    exerciseId: 'bench',
    exerciseName: 'Жим',
    sets: sets.map(([reps, weightKg]) => factSet(reps, weightKg)),
    ...(removedBefore === undefined ? {} : { removedBefore })
  };
}

describe('restoreRemovedExercises', () => {
  const squat: WorkoutSessionExercise = { exerciseId: 'squat', exerciseName: 'Присед', sets: [factSet(8, 80)] };
  const benchPlace = { exerciseId: 'bench' };
  const squatPlace = { exerciseId: 'squat' };

  it('без убранных вхождений мест не добавляет', () => {
    const bench = benchFact([[8, 60]]);

    expect(restoreRemovedExercises([])).toEqual([]);
    expect(restoreRemovedExercises([squat, bench])).toEqual([
      { exerciseId: 'squat', exercise: squat },
      { exerciseId: 'bench', exercise: bench }
    ]);
  });

  it('ставит места убранных перед оставшимся вхождением', () => {
    const bench = benchFact([[8, 60]], 2);

    expect(restoreRemovedExercises([squat, bench])).toEqual([
      { exerciseId: 'squat', exercise: squat },
      benchPlace,
      benchPlace,
      { exerciseId: 'bench', exercise: bench }
    ]);
  });

  it('число убранных считается от начала тренировки: уже восстановленные места не повторяются', () => {
    const second = benchFact([[8, 60]], 1);
    const third = benchFact([[6, 70]], 1);
    const fifth = benchFact([[4, 80]], 2);

    expect(restoreRemovedExercises([second, third, fifth])).toEqual([
      benchPlace,
      { exerciseId: 'bench', exercise: second },
      { exerciseId: 'bench', exercise: third },
      benchPlace,
      { exerciseId: 'bench', exercise: fifth }
    ]);
  });

  it('разные упражнения считаются отдельно', () => {
    const bench = benchFact([[8, 60]], 1);
    const removedSquat = { ...squat, removedBefore: 1 };

    expect(restoreRemovedExercises([bench, removedSquat])).toEqual([
      benchPlace,
      { exerciseId: 'bench', exercise: bench },
      squatPlace,
      { exerciseId: 'squat', exercise: removedSquat }
    ]);
  });
});

describe('buildWorkoutComparison: убранные вхождения повторяющегося упражнения', () => {
  type RowValues = readonly [planText: string, factText: string, status: string];

  function buildBenchComparison(planSets: readonly (readonly SetValues[])[], exercises: WorkoutSession['exercises']) {
    return buildWorkoutComparison(
      {
        ...plan,
        exercises: planSets.map(sets => ({
          exerciseId: 'bench',
          exerciseName: 'Жим',
          sets: sets.map(([reps, weightKg]) => ({ reps, weightKg }))
        }))
      },
      { ...session, exercises }
    );
  }

  function toRowValues(comparison: ReturnType<typeof buildWorkoutComparison>): RowValues[] {
    return comparison.rows.map(row => [row.planText, row.factText, row.status]);
  }

  /** Строки выполненных вхождений с номерами: у убранного и пустого вхождения отметки разные, у выполненных — нет. */
  function toDoneRows(rows: readonly RowValues[]): (readonly [number, RowValues])[] {
    return rows.flatMap((row, index) => (row[1] === '—' ? [] : [[index, row] as const]));
  }

  const twoSets: readonly (readonly SetValues[])[] = [[[10, 50]], [[8, 60]]];
  const threeSets: readonly (readonly SetValues[])[] = [[[10, 50]], [[8, 60]], [[6, 70]]];

  type RemovedCase = {
    readonly name: string;
    readonly planSets: readonly (readonly SetValues[])[];
    readonly removed: readonly WorkoutSessionExercise[];
    readonly removedRows: readonly RowValues[];
    readonly kept: readonly WorkoutSessionExercise[];
    readonly keptRows: readonly RowValues[];
  };

  const cases: readonly RemovedCase[] = [
    {
      name: 'убрано первое',
      planSets: twoSets,
      removed: [benchFact([[8, 62]], 1)],
      removedRows: [
        ['10×50 кг', '—', 'not_done'],
        ['8×60 кг', '8×62 кг', 'deviated']
      ],
      kept: [benchFact([]), benchFact([[8, 62]])],
      keptRows: [
        ['10×50 кг', '—', 'deviated'],
        ['8×60 кг', '8×62 кг', 'deviated']
      ]
    },
    {
      name: 'убрано среднее',
      planSets: threeSets,
      removed: [benchFact([[10, 52]]), benchFact([[6, 72]], 1)],
      removedRows: [
        ['10×50 кг', '10×52 кг', 'deviated'],
        ['8×60 кг', '—', 'not_done'],
        ['6×70 кг', '6×72 кг', 'deviated']
      ],
      kept: [benchFact([[10, 52]]), benchFact([]), benchFact([[6, 72]])],
      keptRows: [
        ['10×50 кг', '10×52 кг', 'deviated'],
        ['8×60 кг', '—', 'deviated'],
        ['6×70 кг', '6×72 кг', 'deviated']
      ]
    },
    {
      name: 'убрано последнее',
      planSets: twoSets,
      removed: [benchFact([[10, 52]])],
      removedRows: [
        ['10×50 кг', '10×52 кг', 'deviated'],
        ['8×60 кг', '—', 'not_done']
      ],
      kept: [benchFact([[10, 52]]), benchFact([])],
      keptRows: [
        ['10×50 кг', '10×52 кг', 'deviated'],
        ['8×60 кг', '—', 'deviated']
      ]
    },
    {
      name: 'убрано несколько',
      planSets: threeSets,
      removed: [benchFact([[6, 72]], 2)],
      removedRows: [
        ['10×50 кг', '—', 'not_done'],
        ['8×60 кг', '—', 'not_done'],
        ['6×70 кг', '6×72 кг', 'deviated']
      ],
      kept: [benchFact([]), benchFact([]), benchFact([[6, 72]])],
      keptRows: [
        ['10×50 кг', '—', 'deviated'],
        ['8×60 кг', '—', 'deviated'],
        ['6×70 кг', '6×72 кг', 'deviated']
      ]
    },
    {
      name: 'убранное после пропущенного',
      planSets: threeSets,
      removed: [benchFact([]), benchFact([[6, 72]], 1)],
      removedRows: [
        ['10×50 кг', '—', 'deviated'],
        ['8×60 кг', '—', 'not_done'],
        ['6×70 кг', '6×72 кг', 'deviated']
      ],
      kept: [benchFact([]), benchFact([]), benchFact([[6, 72]])],
      keptRows: [
        ['10×50 кг', '—', 'deviated'],
        ['8×60 кг', '—', 'deviated'],
        ['6×70 кг', '6×72 кг', 'deviated']
      ]
    },
    {
      name: 'убранное перед пропущенным',
      planSets: threeSets,
      removed: [benchFact([], 1), benchFact([[6, 72]], 1)],
      removedRows: [
        ['10×50 кг', '—', 'not_done'],
        ['8×60 кг', '—', 'deviated'],
        ['6×70 кг', '6×72 кг', 'deviated']
      ],
      kept: [benchFact([]), benchFact([]), benchFact([[6, 72]])],
      keptRows: [
        ['10×50 кг', '—', 'deviated'],
        ['8×60 кг', '—', 'deviated'],
        ['6×70 кг', '6×72 кг', 'deviated']
      ]
    },
    {
      name: 'выполненное точно совпало с чужой строкой',
      planSets: twoSets,
      removed: [benchFact([[10, 50]], 1)],
      removedRows: [
        ['10×50 кг', '10×50 кг', 'matched'],
        ['8×60 кг', '—', 'not_done']
      ],
      kept: [benchFact([]), benchFact([[10, 50]])],
      keptRows: [
        ['10×50 кг', '10×50 кг', 'matched'],
        ['8×60 кг', '—', 'deviated']
      ]
    },
    {
      name: 'вхождение добавлено сверх плана',
      planSets: [[[10, 50]]],
      removed: [benchFact([[5, 40]], 1)],
      removedRows: [
        ['10×50 кг', '—', 'not_done'],
        ['—', '5×40 кг', 'extra']
      ],
      kept: [benchFact([]), benchFact([[5, 40]])],
      keptRows: [
        ['10×50 кг', '—', 'deviated'],
        ['—', '5×40 кг', 'extra']
      ]
    }
  ];

  it.each(cases)('$name: строки после «Удалить»', ({ planSets, removed, removedRows }) => {
    expect(toRowValues(buildBenchComparison(planSets, removed))).toEqual(removedRows);
  });

  it.each(cases)('$name: строки после «Оставить»', ({ planSets, kept, keptRows }) => {
    expect(toRowValues(buildBenchComparison(planSets, kept))).toEqual(keptRows);
  });

  // Равенство обещано, когда у всех упражнений плана есть подходы.
  it.each(cases)('$name: выполненные вхождения в тех же строках, что при «Оставить»', ({ planSets, removed, kept }) => {
    expect(toDoneRows(toRowValues(buildBenchComparison(planSets, removed)))).toEqual(
      toDoneRows(toRowValues(buildBenchComparison(planSets, kept)))
    );
  });

  it('место убранного не совпадает точно со строкой плана без подходов', () => {
    expect(toRowValues(buildBenchComparison([[[8, 60]], []], [benchFact([[8, 62]], 1)]))).toEqual([
      ['8×60 кг', '—', 'not_done'],
      ['—', '8×62 кг', 'deviated']
    ]);
  });

  it('итоги факта не считают места убранных', () => {
    expect(buildBenchComparison(threeSets, [benchFact([[6, 72]], 2)]).factTotals).toEqual({
      exerciseCount: 1,
      setCount: 1,
      volumeKg: 432
    });
  });
});
