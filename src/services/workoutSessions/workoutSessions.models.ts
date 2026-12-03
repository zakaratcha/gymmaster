import type { PlannedWorkout } from '../plans/plans.models.ts';

export type WorkoutSessionStatus = 'in_progress' | 'completed';

export type WorkoutSessionSet = {
  readonly reps: number;
  readonly weightKg: number;
};

export type WorkoutSessionExercise = {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly sets: readonly WorkoutSessionSet[];
};

export type WorkoutSession = {
  readonly id: string;
  readonly clientId: string;
  readonly plannedWorkoutId?: string;
  readonly splitTag: string;
  readonly status: WorkoutSessionStatus;
  readonly startedAt: string;
  readonly completedAt?: string;
  readonly exercises: readonly WorkoutSessionExercise[];
  readonly plan: PlannedWorkout | null;
};

export type WorkoutSessionExerciseInput = {
  readonly exerciseId: string;
  readonly sets: readonly WorkoutSessionSet[];
};

export type CreateWorkoutSessionRequest = {
  readonly plannedWorkoutId?: string;
  readonly splitTag?: string;
};

export type UpdateWorkoutSessionRequest = {
  readonly exercises: readonly WorkoutSessionExerciseInput[];
};

export type WorkoutSessionResponse = {
  readonly workoutSession: WorkoutSession;
};

export type WorkoutSessionActiveResponse = {
  readonly workoutSession: WorkoutSession | null;
};

export type ActiveWorkoutSession = {
  readonly id: string;
  readonly clientId: string;
  readonly clientName: string;
  readonly splitTag: string;
  readonly startedAt: string;
};

export type ActiveWorkoutSessionsResponse = {
  readonly workoutSessions: readonly ActiveWorkoutSession[];
};

export type WorkoutSessionLatestCompletedResponse = {
  readonly workoutSession: WorkoutSession | null;
};

export type WorkoutSessionPreviousResponse = {
  readonly workoutSession: WorkoutSession | null;
};

export type CompletedWorkoutSessionSummary = {
  readonly id: string;
  readonly splitTag: string;
  readonly completedAt: string;
  readonly exerciseCount: number;
  readonly setCount: number;
  readonly volumeKg: number;
};

export type CompletedWorkoutSessionsResponse = {
  readonly workoutSessions: readonly CompletedWorkoutSessionSummary[];
};

export type WorkoutFocus = {
  readonly position: number;
  readonly exerciseId: string;
};
