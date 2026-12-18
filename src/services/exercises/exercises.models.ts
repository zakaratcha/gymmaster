export type Exercise = {
  readonly id: string;
  readonly name: string;
  readonly notes?: string;
  readonly archivedAt?: string;
  /** Есть хотя бы в одном плане или в одной тренировке тренера. */
  readonly used: boolean;
};

export type CreateExerciseRequest = {
  readonly name: string;
  readonly notes?: string;
};

export type UpdateExerciseRequest = {
  readonly name?: string;
  readonly notes?: string | null;
  readonly archived?: boolean;
};

export type ExercisesListResponse = {
  readonly exercises: readonly Exercise[];
};

export type ExerciseResponse = {
  readonly exercise: Exercise;
};

/** Неиспользованное упражнение удалено насовсем, используемое перенесено в архив или осталось в нём. */
export type DeleteExerciseResponse =
  | { readonly result: 'deleted' }
  | { readonly result: 'archived'; readonly exercise: Exercise };
