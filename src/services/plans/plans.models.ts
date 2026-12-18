import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import type { SetValue, SetValueInput } from '../setValues/setValues.models.ts';

export type PlannedSet = {
  /** По значению на каждую меру упражнения, в порядке мер. */
  readonly values: readonly SetValue[];
};

export type PlannedExercise = {
  readonly exerciseId: string;
  readonly exerciseName: string;
  /** Нынешние меры упражнения. */
  readonly measures: readonly Measure[];
  readonly sets: readonly PlannedSet[];
};

export type PlannedWorkout = {
  readonly id: string;
  readonly clientId: string;
  readonly plannedDate: string;
  readonly splitTag: string;
  readonly exercises: readonly PlannedExercise[];
};

export type PlannedSetInput = {
  readonly values: readonly SetValueInput[];
};

export type PlannedExerciseInput = {
  readonly exerciseId: string;
  readonly sets: readonly PlannedSetInput[];
};

export type CreatePlannedWorkoutRequest = {
  readonly plannedDate: string;
  readonly splitTag: string;
  readonly exercises: readonly PlannedExerciseInput[];
};

export type UpdatePlannedWorkoutRequest = {
  readonly plannedDate?: string;
  readonly splitTag?: string;
  readonly exercises?: readonly PlannedExerciseInput[];
};

export type PlansListPeriod = 'upcoming' | 'past';

export type PlansListResponse = {
  readonly plans: readonly PlannedWorkout[];
};

export type PlanResponse = {
  readonly plan: PlannedWorkout;
};
