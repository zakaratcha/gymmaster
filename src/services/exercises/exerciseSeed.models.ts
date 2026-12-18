import type { ReadyMeasureId } from './exerciseMeasures.models.ts';
import type { ExerciseTags } from './exerciseTags.models.ts';

type ExerciseSeedItem = Pick<ExerciseTags, 'equipment' | 'muscleGroups'> & {
  readonly name: string;
  readonly measures: readonly ReadyMeasureId[];
};

/** Стартовый справочник новой учётки с группами мышц, оборудованием и мерами подхода. */
export const exerciseSeed: readonly ExerciseSeedItem[] = [
  {
    name: 'Приседание со штангой',
    muscleGroups: ['quads', 'glutes'],
    equipment: ['free_weight'],
    measures: ['weight', 'reps']
  },
  { name: 'Жим лёжа', muscleGroups: ['chest', 'triceps'], equipment: ['free_weight'], measures: ['weight', 'reps'] },
  {
    name: 'Становая тяга',
    muscleGroups: ['hamstrings', 'glutes', 'lower_back'],
    equipment: ['free_weight'],
    measures: ['weight', 'reps']
  },
  { name: 'Тяга верхнего блока', muscleGroups: ['lats'], equipment: ['machine'], measures: ['weight', 'reps'] },
  { name: 'Тяга штанги в наклоне', muscleGroups: ['lats'], equipment: ['free_weight'], measures: ['weight', 'reps'] },
  { name: 'Жим гантелей', muscleGroups: ['chest'], equipment: ['free_weight'], measures: ['weight', 'reps'] },
  { name: 'Выпады', muscleGroups: ['quads', 'glutes'], equipment: ['free_weight'], measures: ['weight', 'reps'] },
  {
    name: 'Румынская тяга',
    muscleGroups: ['hamstrings', 'glutes'],
    equipment: ['free_weight'],
    measures: ['weight', 'reps']
  },
  { name: 'Подтягивания', muscleGroups: ['lats', 'biceps'], equipment: ['none'], measures: ['reps'] },
  { name: 'Отжимания', muscleGroups: ['chest', 'triceps'], equipment: ['none'], measures: ['reps'] },
  { name: 'Планка', muscleGroups: ['abs'], equipment: ['none'], measures: ['time'] },
  {
    name: 'Сгибание рук со штангой',
    muscleGroups: ['biceps'],
    equipment: ['free_weight'],
    measures: ['weight', 'reps']
  },
  { name: 'Разгибание рук на блоке', muscleGroups: ['triceps'], equipment: ['machine'], measures: ['weight', 'reps'] },
  { name: 'Подъём на носки', muscleGroups: ['calves'], equipment: ['machine'], measures: ['weight', 'reps'] }
];

export const exerciseSeedNames: readonly string[] = exerciseSeed.map(item => item.name);
