import type { PlannedWorkout } from '../plans/plans.models.ts';
import { formatSetsText } from '../util/format.utils.ts';
import type {
  WorkoutComparison,
  WorkoutComparisonRow,
  WorkoutComparisonTotals,
  WorkoutExercisePlace
} from './workoutComparison.models.ts';
import type { WorkoutSession, WorkoutSessionExercise } from './workoutSessions.models.ts';

type ComparableSet = {
  readonly reps: number;
  readonly weightKg: number;
};

type ComparableExercise = {
  readonly sets: readonly ComparableSet[];
};

const EMPTY_VALUE = '—';

export function calculateVolumeKg(sets: readonly ComparableSet[]): number {
  return sets.reduce((total, set) => total + set.reps * set.weightKg, 0);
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

function areSetsEqual(planSets: readonly ComparableSet[], factSets: readonly ComparableSet[]): boolean {
  if (planSets.length !== factSets.length) {
    return false;
  }

  return planSets.every((planSet, index) => {
    const factSet = factSets[index];
    return factSet !== undefined && factSet.reps === planSet.reps && factSet.weightKg === planSet.weightKg;
  });
}

function calculateTotals(exercises: readonly ComparableExercise[]): WorkoutComparisonTotals {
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
  const planVolumeKg = calculateVolumeKg(planExercise.sets);

  if (factExercise === undefined) {
    return {
      exerciseId: planExercise.exerciseId,
      exerciseName: planExercise.exerciseName,
      planText: formatSetsText(planExercise.sets),
      factText: EMPTY_VALUE,
      status: 'not_done',
      planVolumeKg,
      factVolumeKg: 0
    };
  }

  return {
    exerciseId: planExercise.exerciseId,
    exerciseName: factExercise.exerciseName,
    planText: formatSetsText(planExercise.sets),
    factText: formatSetsText(factExercise.sets),
    status: areSetsEqual(planExercise.sets, factExercise.sets) ? 'matched' : 'deviated',
    planVolumeKg,
    factVolumeKg: calculateVolumeKg(factExercise.sets)
  };
}

function buildExtraRow(factExercise: WorkoutSessionExercise): WorkoutComparisonRow {
  return {
    exerciseId: factExercise.exerciseId,
    exerciseName: factExercise.exerciseName,
    planText: EMPTY_VALUE,
    factText: formatSetsText(factExercise.sets),
    status: 'extra',
    planVolumeKg: 0,
    factVolumeKg: calculateVolumeKg(factExercise.sets)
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
