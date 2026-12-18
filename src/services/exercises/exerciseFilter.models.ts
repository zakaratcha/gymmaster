import { type ExerciseTags, noExerciseTags } from './exerciseTags.models.ts';

/** Поиск по названию и выбранные теги; пустой поиск и пустое поле тегов список не сужают. */
export type ExerciseFilter = ExerciseTags & {
  readonly query: string;
};

export const noExerciseFilter: ExerciseFilter = { ...noExerciseTags, query: '' };
