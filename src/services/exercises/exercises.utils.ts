import type { Exercise } from './exercises.models.ts';

export function filterExercisesBySearch(exercises: readonly Exercise[], query: string): Exercise[] {
  const needle = normalizeExerciseName(query);
  if (needle.length === 0) {
    return [...exercises];
  }

  return exercises.filter(exercise => normalizeExerciseName(exercise.name).includes(needle));
}

export function selectExercises(exercises: readonly Exercise[], archived: boolean, query: string): Exercise[] {
  const selected = exercises.filter(exercise => (exercise.archivedAt !== undefined) === archived);
  return filterExercisesBySearch(selected, query);
}

/** Название в сохраняемом виде: без пробелов по краям, идущие подряд пробельные символы — одним пробелом. */
export function cleanExerciseName(name: string): string {
  return name.trim().replaceAll(/\s+/g, ' ');
}

/** Название для правила совпадения: без различия регистра, лишних пробелов и «ё» / «е». */
export function normalizeExerciseName(name: string): string {
  return cleanExerciseName(name).toLowerCase().replaceAll('ё', 'е');
}

/** Упражнение с тем же названием: сначала рабочее, затем архивное. */
export function findExerciseByName(exercises: readonly Exercise[], name: string): Exercise | undefined {
  const wanted = normalizeExerciseName(name);
  if (wanted.length === 0) {
    return undefined;
  }

  const matches = exercises.filter(exercise => normalizeExerciseName(exercise.name) === wanted);
  return matches.find(exercise => exercise.archivedAt === undefined) ?? matches[0];
}
