import type { ExerciseFilter } from './exerciseFilter.models.ts';
import type { Exercise } from './exercises.models.ts';
import { filterExercisesBySearch } from './exercises.utils.ts';
import { noExerciseTags } from './exerciseTags.models.ts';
import { cleanCustomTags, includesCustomTag, includesMuscleGroup, sortCustomTags } from './exerciseTags.utils.ts';

/** Упражнения, которые подходят под поиск и под каждое непустое поле тегов, в прежнем порядке. */
export function filterExercises(exercises: readonly Exercise[], filter: ExerciseFilter): Exercise[] {
  return filterExercisesBySearch(exercises, filter.query).filter(
    exercise =>
      matchesField(filter.muscleGroups, wanted => includesMuscleGroup(exercise.muscleGroups, wanted)) &&
      matchesField(filter.equipment, wanted => exercise.equipment.includes(wanted)) &&
      matchesField(filter.customTags, wanted => includesCustomTag(exercise.customTags, wanted))
  );
}

/** Поле без выбранных значений подходит любому упражнению, иначе хватает одного совпадения. */
function matchesField<T>(selected: readonly T[], hasTag: (wanted: T) => boolean): boolean {
  return selected.length === 0 || selected.some(wanted => hasTag(wanted));
}

/** Сколько тегов выбрано во всех полях. */
export function countFilterTags({ muscleGroups, equipment, customTags }: ExerciseFilter): number {
  return muscleGroups.length + equipment.length + customTags.length;
}

/** Фильтр сужает список: введён непустой поиск или выбран тег. */
export function isExerciseFilterActive(filter: ExerciseFilter): boolean {
  return filter.query.trim().length > 0 || countFilterTags(filter) > 0;
}

/** Фильтр без тегов, с прежним поиском. */
export function clearFilterTags(filter: ExerciseFilter): ExerciseFilter {
  return { ...filter, ...noExerciseTags };
}

/** Фильтр без своих тегов, которых нет среди предложенных. */
export function keepOfferedCustomTags(filter: ExerciseFilter, offered: readonly string[]): ExerciseFilter {
  return { ...filter, customTags: filter.customTags.filter(tag => includesCustomTag(offered, tag)) };
}

/** Различные свои теги упражнений по алфавиту. */
export function collectCustomTags(exercises: readonly Exercise[]): string[] {
  return sortCustomTags(cleanCustomTags(exercises.flatMap(exercise => exercise.customTags)));
}
