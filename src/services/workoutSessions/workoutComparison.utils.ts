import type { ReadyMeasureId } from '../exercises/exerciseMeasures.models.ts';
import type { PlannedWorkout } from '../plans/plans.models.ts';
import { formatSetsText } from '../setValues/setTexts.utils.ts';
import type { SetValue, SetValueInput } from '../setValues/setValues.models.ts';
import { areSetsEqual } from '../setValues/setValues.utils.ts';
import type {
  VolumePair,
  WorkoutComparison,
  WorkoutComparisonRow,
  WorkoutComparisonTotals,
  WorkoutExercisePlace
} from './workoutComparison.models.ts';
import type { WorkoutSession, WorkoutSessionExercise } from './workoutSessions.models.ts';

type SetWithValues = {
  readonly values: readonly (SetValue | SetValueInput)[];
};

type ExerciseWithSets = {
  readonly sets: readonly SetWithValues[];
};

const EMPTY_VALUE = '—';

/** Значение меры подхода: `undefined` — такой меры у подхода нет, `null` — значение пусто. */
function findValue({ values }: SetWithValues, id: ReadyMeasureId): number | null | undefined {
  return values.find(item => ('measure' in item ? item.measure.id : item.measureId) === id)?.value;
}

/** Объём подходов — вес × повторы; подход без веса или повторов в него не входит. */
export function calculateVolumeKg(sets: readonly SetWithValues[]): number {
  return sets.reduce((total, set) => total + (findValue(set, 'weight') ?? 0) * (findValue(set, 'reps') ?? 0), 0);
}

// Решают меры, а не числа: у подхода с незаполненным весом объём есть и равен нулю.
function hasVolume(sets: readonly SetWithValues[]): boolean {
  return sets.some(set => findValue(set, 'weight') !== undefined && findValue(set, 'reps') !== undefined);
}

/**
 * Объёмы двух сторон сравнения. `undefined` — сравнивать нечего: подходов с весом и повторами нет ни на одной стороне
 * или на одной из них есть только другие подходы. Сторона совсем без подходов — 0 кг.
 */
export function compareVolumes(
  first: readonly SetWithValues[],
  second: readonly SetWithValues[]
): VolumePair | undefined {
  const sides = [first, second].filter(sets => sets.length > 0);
  if (sides.length === 0 || !sides.every(sets => hasVolume(sets))) {
    return undefined;
  }

  return { firstKg: calculateVolumeKg(first), secondKg: calculateVolumeKg(second) };
}

function buildVolume(
  planSets: readonly SetWithValues[],
  factSets: readonly SetWithValues[]
): Pick<WorkoutComparisonRow, 'volume'> {
  const volumes = compareVolumes(planSets, factSets);
  return volumes === undefined ? {} : { volume: { planKg: volumes.firstKg, factKg: volumes.secondKg } };
}

/**
 * Упражнения тренировки вместе с местами вхождений, убранных при завершении: без них оставшиеся вхождения
 * повторяющегося упражнения сдвинулись бы. Убранные после последнего вхождения никого не сдвигают и не восстанавливаются.
 */
export function restoreRemovedExercises(exercises: readonly WorkoutSessionExercise[]): WorkoutExercisePlace[] {
  const restoredCounts = new Map<string, number>();

  return exercises.flatMap(exercise => {
    const { exerciseId, removedBefore = 0 } = exercise;
    const missingCount = Math.max(0, removedBefore - (restoredCounts.get(exerciseId) ?? 0));
    restoredCounts.set(exerciseId, (restoredCounts.get(exerciseId) ?? 0) + missingCount);
    const removedPlaces: WorkoutExercisePlace[] = Array.from({ length: missingCount }, () => ({ exerciseId }));

    return [...removedPlaces, { exerciseId, exercise }];
  });
}

function calculateTotals(exercises: readonly ExerciseWithSets[]): WorkoutComparisonTotals {
  return {
    exerciseCount: exercises.length,
    setCount: exercises.reduce((total, exercise) => total + exercise.sets.length, 0),
    volumeKg: exercises.reduce((total, exercise) => total + calculateVolumeKg(exercise.sets), 0)
  };
}

function isSameUnusedExercise(
  factPlace: WorkoutExercisePlace,
  index: number,
  usedIndexes: ReadonlySet<number>,
  planExercise: PlannedWorkout['exercises'][number]
): boolean {
  return !usedIndexes.has(index) && factPlace.exerciseId === planExercise.exerciseId;
}

function findExactFactExerciseIndex(
  factPlaces: readonly WorkoutExercisePlace[],
  usedIndexes: ReadonlySet<number>,
  planExercise: PlannedWorkout['exercises'][number]
): number {
  for (const [index, factPlace] of factPlaces.entries()) {
    if (!isSameUnusedExercise(factPlace, index, usedIndexes, planExercise)) {
      continue;
    }

    // Место убранного вхождения в точном совпадении не участвует: оно встало бы в пару с упражнением без подходов.
    if (factPlace.exercise !== undefined && areSetsEqual(planExercise.sets, factPlace.exercise.sets)) {
      return index;
    }
  }

  return -1;
}

function findFirstUnusedFactExerciseIndex(
  factPlaces: readonly WorkoutExercisePlace[],
  usedIndexes: ReadonlySet<number>,
  planExercise: PlannedWorkout['exercises'][number]
): number {
  for (const [index, factPlace] of factPlaces.entries()) {
    if (isSameUnusedExercise(factPlace, index, usedIndexes, planExercise)) {
      return index;
    }
  }

  return -1;
}

function buildPlanRow(
  planExercise: PlannedWorkout['exercises'][number],
  factExercise?: WorkoutSessionExercise
): WorkoutComparisonRow {
  if (factExercise === undefined) {
    return {
      exerciseId: planExercise.exerciseId,
      exerciseName: planExercise.exerciseName,
      planText: formatSetsText(planExercise.sets),
      factText: EMPTY_VALUE,
      status: 'not_done',
      ...buildVolume(planExercise.sets, [])
    };
  }

  return {
    exerciseId: planExercise.exerciseId,
    exerciseName: factExercise.exerciseName,
    planText: formatSetsText(planExercise.sets),
    factText: formatSetsText(factExercise.sets),
    status: areSetsEqual(planExercise.sets, factExercise.sets) ? 'matched' : 'deviated',
    ...buildVolume(planExercise.sets, factExercise.sets)
  };
}

function buildExtraRow(factExercise: WorkoutSessionExercise): WorkoutComparisonRow {
  return {
    exerciseId: factExercise.exerciseId,
    exerciseName: factExercise.exerciseName,
    planText: EMPTY_VALUE,
    factText: formatSetsText(factExercise.sets),
    status: 'extra',
    ...buildVolume([], factExercise.sets)
  };
}

export function buildWorkoutComparison(plan: PlannedWorkout | null, session: WorkoutSession): WorkoutComparison {
  if (plan === null) {
    return {
      rows: [],
      planTotals: { exerciseCount: 0, setCount: 0, volumeKg: 0 },
      factTotals: { exerciseCount: 0, setCount: 0, volumeKg: 0 }
    };
  }

  const factPlaces = restoreRemovedExercises(session.exercises);
  const usedFactIndexes = new Set<number>();
  const factIndexByPlanIndex = plan.exercises.map(() => -1);

  for (const [planIndex, planExercise] of plan.exercises.entries()) {
    const factIndex = findExactFactExerciseIndex(factPlaces, usedFactIndexes, planExercise);
    if (factIndex === -1) {
      continue;
    }

    usedFactIndexes.add(factIndex);
    factIndexByPlanIndex[planIndex] = factIndex;
  }

  const rows: WorkoutComparisonRow[] = [];

  for (const [planIndex, planExercise] of plan.exercises.entries()) {
    let factIndex = factIndexByPlanIndex[planIndex] ?? -1;
    if (factIndex === -1) {
      factIndex = findFirstUnusedFactExerciseIndex(factPlaces, usedFactIndexes, planExercise);
      if (factIndex !== -1) {
        usedFactIndexes.add(factIndex);
      }
    }

    if (factIndex === -1) {
      rows.push(buildPlanRow(planExercise));
      continue;
    }

    rows.push(buildPlanRow(planExercise, factPlaces[factIndex]?.exercise));
  }

  factPlaces.forEach(({ exercise }, index) => {
    if (exercise !== undefined && !usedFactIndexes.has(index)) {
      rows.push(buildExtraRow(exercise));
    }
  });

  return {
    rows,
    planTotals: calculateTotals(plan.exercises),
    factTotals: calculateTotals(session.exercises)
  };
}
