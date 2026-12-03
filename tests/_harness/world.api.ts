import { type IWorldOptions, World } from '@cucumber/cucumber';

import type { ApiError } from '../../src/services/api/api.models';
import type { AuthResult } from '../../src/services/auth/auth.models';
import type { Client } from '../../src/services/clients/clients.models';
import type { ExerciseHistoryResponse } from '../../src/services/exerciseHistory/exerciseHistory.models';
import type { Exercise } from '../../src/services/exercises/exercises.models';
import type { PlannedWorkout } from '../../src/services/plans/plans.models';
import type { AdminTrainer, Trainer } from '../../src/services/trainers/trainers.models';
import type {
  ActiveWorkoutSession,
  CompletedWorkoutSessionSummary,
  WorkoutSession
} from '../../src/services/workoutSessions/workoutSessions.models';

export class ApiWorld extends World {
  adminTrainer?: AdminTrainer;
  adminTrainers?: readonly AdminTrainer[];
  authResult?: AuthResult;
  /** Результаты входов сценария, получивших ответ 200, по порядку. */
  authResults?: readonly AuthResult[];
  /** Исходы одновременных входов: ответ 200 или отказ API. */
  loginOutcomes?: readonly (AuthResult | ApiError)[];
  /** Исходы одновременных смен пароля: `undefined` — смена прошла. */
  passwordChangeOutcomes?: readonly (ApiError | undefined)[];
  /** Исходная строка записи журнала, найденной последней проверкой. */
  authJournalLine?: string;
  lastError?: ApiError;
  passwordChangeError?: ApiError;
  activeWorkoutSessions?: readonly ActiveWorkoutSession[];
  activeWorkoutSession?: WorkoutSession | null;
  archivedExercise?: Exercise;
  client?: Client;
  clients?: readonly Client[];
  completedWorkoutSessions?: readonly CompletedWorkoutSessionSummary[];
  exercise?: Exercise;
  exerciseHistory?: ExerciseHistoryResponse;
  historyFixtures?: readonly {
    readonly sessionId: string;
    readonly exerciseName: string;
    readonly sets: readonly { readonly reps: number; readonly weightKg: number }[];
  }[];
  exercises?: readonly Exercise[];
  firstCompletedAt?: string;
  foreignExercise?: Exercise;
  latestCompletedSession?: WorkoutSession | null;
  plan?: PlannedWorkout;
  plans?: readonly PlannedWorkout[];
  previousWorkoutSession?: WorkoutSession | null;
  secondaryClient?: Client;
  secondaryPlan?: PlannedWorkout;
  splitTags?: readonly string[];
  trainer?: Trainer;
  trainerClient?: Client;
  trainerWorkoutSession?: WorkoutSession;
  workoutSession?: WorkoutSession;
  workoutSessions?: readonly WorkoutSession[];

  constructor(options: IWorldOptions) {
    super(options);
  }
}
