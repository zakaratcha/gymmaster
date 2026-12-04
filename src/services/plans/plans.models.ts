export type PlannedSet = {
  readonly reps: number;
  readonly weightKg: number;
};

export const PLAN_REST_SECONDS_MIN = 1;
export const PLAN_REST_SECONDS_MAX = 3600;

export type PlannedExercise = {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly sets: readonly PlannedSet[];
  /** Отдых между подходами в секундах; `null` — не задан. */
  readonly restSeconds: number | null;
};

export type PlannedWorkout = {
  readonly id: string;
  readonly clientId: string;
  readonly plannedDate: string;
  readonly splitTag: string;
  readonly exercises: readonly PlannedExercise[];
};

export type PlannedSetInput = {
  readonly reps: number;
  readonly weightKg: number;
};

export type PlannedExerciseInput = {
  readonly exerciseId: string;
  readonly sets: readonly PlannedSetInput[];
  readonly restSeconds?: number | null;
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

export type PlansListResponse = {
  readonly plans: readonly PlannedWorkout[];
};

export type PlanResponse = {
  readonly plan: PlannedWorkout;
};

/** Разбор поля «Отдых» редактора плана: `null` — отдых не задан. */
export type PlanRestInputResult = { readonly ok: true; readonly value: number | null } | { readonly ok: false };
