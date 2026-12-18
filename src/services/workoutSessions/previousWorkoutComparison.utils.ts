import { formatSetsText } from '../util/format.utils.ts';
import type { PreviousWorkoutComparison, PreviousWorkoutComparisonRow } from './previousWorkoutComparison.models.ts';
import type { WorkoutExercisePlace } from './workoutComparison.models.ts';
import { calculateVolumeKg, restoreRemovedExercises } from './workoutComparison.utils.ts';
import type { WorkoutSession, WorkoutSessionExercise, WorkoutSessionSet } from './workoutSessions.models.ts';

const EMPTY_VALUE = '—';

function areSetsEqual(previousSets: readonly WorkoutSessionSet[], currentSets: readonly WorkoutSessionSet[]): boolean {
  if (previousSets.length !== currentSets.length) {
    return false;
  }

  return previousSets.every((previousSet, index) => {
    const currentSet = currentSets[index];
    return (
      currentSet !== undefined && currentSet.reps === previousSet.reps && currentSet.weightKg === previousSet.weightKg
    );
  });
}

function totalVolumeKg(exercises: readonly WorkoutSessionExercise[]): number {
  let total = 0;
  for (const exercise of exercises) {
    total += calculateVolumeKg(exercise.sets);
  }

  return total;
}

function isSameUnusedExercise(
  previousPlace: WorkoutExercisePlace,
  index: number,
  usedIndexes: ReadonlySet<number>,
  currentPlace: WorkoutExercisePlace
): boolean {
  return !usedIndexes.has(index) && previousPlace.exerciseId === currentPlace.exerciseId;
}

function findExactPreviousIndex(
  previousPlaces: readonly WorkoutExercisePlace[],
  usedIndexes: ReadonlySet<number>,
  currentPlace: WorkoutExercisePlace
): number {
  for (const [index, previousPlace] of previousPlaces.entries()) {
    if (!isSameUnusedExercise(previousPlace, index, usedIndexes, currentPlace)) {
      continue;
    }

    // Места убранных вхождений в точном совпадении не участвуют: они встали бы в пару с упражнением без подходов.
    if (
      previousPlace.exercise !== undefined &&
      currentPlace.exercise !== undefined &&
      areSetsEqual(previousPlace.exercise.sets, currentPlace.exercise.sets)
    ) {
      return index;
    }
  }

  return -1;
}

function findFirstUnusedPreviousIndex(
  previousPlaces: readonly WorkoutExercisePlace[],
  usedIndexes: ReadonlySet<number>,
  currentPlace: WorkoutExercisePlace
): number {
  for (const [index, previousPlace] of previousPlaces.entries()) {
    if (isSameUnusedExercise(previousPlace, index, usedIndexes, currentPlace)) {
      return index;
    }
  }

  return -1;
}

function buildCurrentRow(
  currentExercise: WorkoutSessionExercise,
  previousExercise?: WorkoutSessionExercise
): PreviousWorkoutComparisonRow {
  return {
    exerciseId: currentExercise.exerciseId,
    exerciseName: currentExercise.exerciseName,
    previousText: previousExercise === undefined ? EMPTY_VALUE : formatSetsText(previousExercise.sets),
    currentText: formatSetsText(currentExercise.sets),
    previousVolumeKg: previousExercise === undefined ? 0 : calculateVolumeKg(previousExercise.sets),
    currentVolumeKg: calculateVolumeKg(currentExercise.sets)
  };
}

function buildPreviousOnlyRow(previousExercise: WorkoutSessionExercise): PreviousWorkoutComparisonRow {
  return {
    exerciseId: previousExercise.exerciseId,
    exerciseName: previousExercise.exerciseName,
    previousText: formatSetsText(previousExercise.sets),
    currentText: EMPTY_VALUE,
    previousVolumeKg: calculateVolumeKg(previousExercise.sets),
    currentVolumeKg: 0
  };
}

export function buildPreviousWorkoutComparison(
  previous: WorkoutSession,
  current: WorkoutSession
): PreviousWorkoutComparison {
  const previousPlaces = restoreRemovedExercises(previous.exercises);
  const currentPlaces = restoreRemovedExercises(current.exercises);
  const usedPreviousIndexes = new Set<number>();
  const exactPreviousIndexByCurrentIndex = new Map<number, number>();

  for (const [currentIndex, currentPlace] of currentPlaces.entries()) {
    const previousIndex = findExactPreviousIndex(previousPlaces, usedPreviousIndexes, currentPlace);
    if (previousIndex === -1) {
      continue;
    }

    usedPreviousIndexes.add(previousIndex);
    exactPreviousIndexByCurrentIndex.set(currentIndex, previousIndex);
  }

  const rows: PreviousWorkoutComparisonRow[] = [];
  const unpairedPreviousIndexes = new Set(previousPlaces.keys());

  for (const [currentIndex, currentPlace] of currentPlaces.entries()) {
    let previousIndex = exactPreviousIndexByCurrentIndex.get(currentIndex) ?? -1;
    if (previousIndex === -1) {
      previousIndex = findFirstUnusedPreviousIndex(previousPlaces, usedPreviousIndexes, currentPlace);
      if (previousIndex !== -1) {
        usedPreviousIndexes.add(previousIndex);
      }
    }

    // Место убранного вхождения строки не даёт, а вхождение прошлой тренировки напротив него остаётся без пары.
    if (currentPlace.exercise === undefined) {
      continue;
    }

    unpairedPreviousIndexes.delete(previousIndex);
    rows.push(buildCurrentRow(currentPlace.exercise, previousPlaces[previousIndex]?.exercise));
  }

  for (const index of unpairedPreviousIndexes) {
    const previousExercise = previousPlaces[index]?.exercise;
    if (previousExercise !== undefined) {
      rows.push(buildPreviousOnlyRow(previousExercise));
    }
  }

  return {
    rows,
    previousVolumeKg: totalVolumeKg(previous.exercises),
    currentVolumeKg: totalVolumeKg(current.exercises)
  };
}
