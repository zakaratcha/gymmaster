import type { Measure, MeasureDraft, MeasureInput } from './exerciseMeasures.models.ts';
import type { ExerciseTags } from './exerciseTags.models.ts';

export type Exercise = ExerciseTags & {
  readonly id: string;
  readonly name: string;
  readonly notes?: string;
  readonly archivedAt?: string;
  /** Есть хотя бы в одном плане или в одной тренировке тренера. */
  readonly used: boolean;
  /** Что записывается в подходе, от 1 до 4 мер по порядку. */
  readonly measures: readonly Measure[];
};

/** Поля формы упражнения в том виде, как их ввёл тренер. */
export type ExerciseDraft = ExerciseTags & {
  readonly name: string;
  readonly notes: string;
  readonly measures: readonly MeasureDraft[];
};

export type CreateExerciseRequest = Partial<ExerciseTags> & {
  readonly name: string;
  readonly notes?: string;
  /** Без списка — «Вес» и «Повторы». */
  readonly measures?: readonly MeasureInput[];
};

/** Каждый переданный список тегов и список мер целиком заменяет прежний. */
export type UpdateExerciseRequest = Partial<ExerciseTags> & {
  readonly name?: string;
  readonly notes?: string | null;
  readonly archived?: boolean;
  readonly measures?: readonly MeasureInput[];
};

export type ExercisesListResponse = {
  readonly exercises: readonly Exercise[];
};

/** Свои теги тренера, которые стоят хотя бы у одного его упражнения, по алфавиту. */
export type CustomTagsResponse = {
  readonly customTags: readonly string[];
};

/** Все свои меры тренера по алфавиту, в том числе те, что не стоят ни в одном упражнении. */
export type CustomMeasuresResponse = {
  readonly customMeasures: readonly Measure[];
};

export type ExerciseResponse = {
  readonly exercise: Exercise;
};

/** Неиспользованное упражнение удалено насовсем, используемое перенесено в архив или осталось в нём. */
export type DeleteExerciseResponse =
  | { readonly result: 'deleted' }
  | { readonly result: 'archived'; readonly exercise: Exercise };
