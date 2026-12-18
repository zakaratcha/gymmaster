import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import type { PlannedWorkout } from '../plans/plans.models.ts';
import type { SetValue, SetValueInput } from '../setValues/setValues.models.ts';

export type WorkoutSessionStatus = 'in_progress' | 'completed';

/** `pending` — не отмечен, `done` — выполнен, `skipped` — пропущен. */
export type WorkoutSessionSetStatus = 'pending' | 'done' | 'skipped';

export const WORKOUT_SESSION_SET_STATUSES: readonly WorkoutSessionSetStatus[] = ['pending', 'done', 'skipped'];

/** Выбор при завершении: убрать упражнения с неотмеченными подходами без выполненных или оставить их пустыми. */
export type UnmarkedSetsChoice = 'delete' | 'keep';

export const UNMARKED_SETS_CHOICES: readonly UnmarkedSetsChoice[] = ['delete', 'keep'];

/** Цель плана: снимок подхода плана на момент старта тренировки, с теми же мерами, что у подхода. */
export type WorkoutSessionSetTarget = {
  readonly values: readonly SetValue[];
};

export type WorkoutSessionSet = {
  readonly id: string;
  /** В тренировке в процессе — по значению на каждую меру упражнения, завершённая хранит свои меры. */
  readonly values: readonly SetValue[];
  readonly status: WorkoutSessionSetStatus;
  readonly target: WorkoutSessionSetTarget | null;
};

/** Состояние подхода для правил отметки во вкладке и в сводке завершения. */
export type WorkoutSetMark = {
  readonly status: WorkoutSessionSetStatus;
  readonly target: WorkoutSessionSetTarget | null;
};

export type WorkoutSetMarkExercise = {
  readonly sets: readonly Pick<WorkoutSetMark, 'status'>[];
};

/** Подход в сохранении факта: без `id` — новый подход без цели, без `status` — выполненный. */
export type WorkoutSessionSetInput = {
  readonly id?: string;
  readonly values: readonly SetValueInput[];
  readonly status?: WorkoutSessionSetStatus;
};

export type WorkoutSessionExercise = {
  readonly exerciseId: string;
  readonly exerciseName: string;
  /** Нынешние меры упражнения, в том числе у завершённой тренировки. */
  readonly measures: readonly Measure[];
  readonly sets: readonly WorkoutSessionSet[];
  /** Сколько вхождений этого упражнения перед этим убрано при завершении; не убирали — поля нет. */
  readonly removedBefore?: number;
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
  readonly sets: readonly WorkoutSessionSetInput[];
};

export type CreateWorkoutSessionRequest = {
  readonly plannedWorkoutId?: string;
  readonly splitTag?: string;
};

export type UpdateWorkoutSessionRequest = {
  readonly exercises: readonly WorkoutSessionExerciseInput[];
};

/** Без `unmarkedSets` завершение работает как `keep`. */
export type CompleteWorkoutSessionRequest = {
  readonly unmarkedSets?: UnmarkedSetsChoice;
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
