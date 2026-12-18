import type { ExerciseTags } from './exerciseTags.models.ts';

export type Exercise = ExerciseTags & {
  readonly id: string;
  readonly name: string;
  readonly notes?: string;
  readonly archivedAt?: string;
  /** Есть хотя бы в одном плане или в одной тренировке тренера. */
  readonly used: boolean;
};

/** Поля формы упражнения в том виде, как их ввёл тренер. */
export type ExerciseDraft = ExerciseTags & {
  readonly name: string;
  readonly notes: string;
};

export type CreateExerciseRequest = Partial<ExerciseTags> & {
  readonly name: string;
  readonly notes?: string;
};

/** Каждый переданный список тегов целиком заменяет прежний. */
export type UpdateExerciseRequest = Partial<ExerciseTags> & {
  readonly name?: string;
  readonly notes?: string | null;
  readonly archived?: boolean;
};

export type ExercisesListResponse = {
  readonly exercises: readonly Exercise[];
};

/** Свои теги тренера, которые стоят хотя бы у одного его упражнения, по алфавиту. */
export type CustomTagsResponse = {
  readonly customTags: readonly string[];
};

export type ExerciseResponse = {
  readonly exercise: Exercise;
};

/** Неиспользованное упражнение удалено насовсем, используемое перенесено в архив или осталось в нём. */
export type DeleteExerciseResponse =
  | { readonly result: 'deleted' }
  | { readonly result: 'archived'; readonly exercise: Exercise };
