import { collapseSpaces } from '../util/text.utils.ts';
import { toMeasureInputs } from './exerciseMeasures.utils.ts';
import type { CreateExerciseRequest, Exercise, ExerciseDraft } from './exercises.models.ts';

export function filterExercisesBySearch(exercises: readonly Exercise[], query: string): Exercise[] {
  const needle = normalizeExerciseName(query);
  if (needle.length === 0) {
    return [...exercises];
  }

  return exercises.filter(exercise => normalizeExerciseName(exercise.name).includes(needle));
}

/** Название в сохраняемом виде: без пробелов по краям, идущие подряд пробельные символы — одним пробелом. */
export function cleanExerciseName(name: string): string {
  return collapseSpaces(name);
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

/** Тело запроса создания: пустые заметки не передаются, теги и меры передаются всегда. */
export function buildCreateExerciseRequest({
  name,
  notes,
  muscleGroups,
  equipment,
  customTags,
  measures
}: ExerciseDraft): CreateExerciseRequest {
  const trimmedNotes = notes.trim();
  return {
    name: name.trim(),
    ...(trimmedNotes.length > 0 && { notes: trimmedNotes }),
    muscleGroups,
    equipment,
    customTags,
    measures: toMeasureInputs(measures)
  };
}

/** Позиция первой записи плана или тренировки с этим упражнением справочника. */
export function findExercisePosition(
  entries: readonly { readonly exerciseId: string }[],
  exerciseId: string
): number | undefined {
  const position = entries.findIndex(entry => entry.exerciseId === exerciseId);
  return position === -1 ? undefined : position;
}
