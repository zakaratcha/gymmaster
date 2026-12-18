import type { ExerciseTags } from './exerciseTags.models.ts';

type ExerciseSeedItem = Pick<ExerciseTags, 'equipment' | 'muscleGroups'> & {
  readonly name: string;
};

/** Стартовый справочник новой учётки с группами мышц и оборудованием. */
export const exerciseSeed: readonly ExerciseSeedItem[] = [
  { name: 'Приседание со штангой', muscleGroups: ['quads', 'glutes'], equipment: ['free_weight'] },
  { name: 'Жим лёжа', muscleGroups: ['chest', 'triceps'], equipment: ['free_weight'] },
  { name: 'Становая тяга', muscleGroups: ['hamstrings', 'glutes', 'lower_back'], equipment: ['free_weight'] },
  { name: 'Тяга верхнего блока', muscleGroups: ['lats'], equipment: ['machine'] },
  { name: 'Тяга штанги в наклоне', muscleGroups: ['lats'], equipment: ['free_weight'] },
  { name: 'Жим гантелей', muscleGroups: ['chest'], equipment: ['free_weight'] },
  { name: 'Выпады', muscleGroups: ['quads', 'glutes'], equipment: ['free_weight'] },
  { name: 'Румынская тяга', muscleGroups: ['hamstrings', 'glutes'], equipment: ['free_weight'] },
  { name: 'Подтягивания', muscleGroups: ['lats', 'biceps'], equipment: ['none'] },
  { name: 'Отжимания', muscleGroups: ['chest', 'triceps'], equipment: ['none'] },
  { name: 'Планка', muscleGroups: ['abs'], equipment: ['none'] },
  { name: 'Сгибание рук со штангой', muscleGroups: ['biceps'], equipment: ['free_weight'] },
  { name: 'Разгибание рук на блоке', muscleGroups: ['triceps'], equipment: ['machine'] },
  { name: 'Подъём на носки', muscleGroups: ['calves'], equipment: ['machine'] }
];

export const exerciseSeedNames: readonly string[] = exerciseSeed.map(item => item.name);
