import type { SetValue } from '../setValues/setValues.models.ts';

export type ExerciseHistorySet = {
  /** Меры, их порядок и значения, с которыми тренировка завершена, а не нынешние меры упражнения. */
  readonly values: readonly SetValue[];
};

export type ExerciseHistoryEntry = {
  readonly sessionId: string;
  readonly completedAt: string;
  readonly sets: readonly ExerciseHistorySet[];
};

export type ExerciseHistoryResponse = {
  readonly clientName: string;
  readonly exerciseName: string;
  readonly entries: readonly ExerciseHistoryEntry[];
};
