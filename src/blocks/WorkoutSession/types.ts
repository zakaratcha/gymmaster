import type {
  WorkoutSessionSetStatus,
  WorkoutSessionSetTarget
} from '../../services/workoutSessions/workoutSessions.models';

export type DraftSet = {
  // Нет у подхода, ещё не сохранённого на сервере.
  readonly id?: string;
  readonly reps: string;
  readonly weightKg: string;
  readonly status: WorkoutSessionSetStatus;
  readonly target: WorkoutSessionSetTarget | null;
};

export type DraftExercise = {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly sets: DraftSet[];
};

export type ExerciseAction = 'up' | 'down' | 'remove';

// done, skip, unmark — отметка подхода с целью плана.
export type SetAction = 'add' | 'remove' | 'done' | 'skip' | 'unmark';

export type SetField = 'reps' | 'weightKg';
