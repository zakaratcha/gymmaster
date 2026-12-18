type TagOption<Id extends string> = {
  readonly id: Id;
  readonly name: string;
};

const muscleGroupCatalog = [
  { id: 'upper', name: 'Верх' },
  { id: 'chest', name: 'Грудь', parentId: 'upper' },
  { id: 'back', name: 'Спина', parentId: 'upper' },
  { id: 'lats', name: 'Широчайшие', parentId: 'back' },
  { id: 'traps', name: 'Трапеция', parentId: 'back' },
  { id: 'shoulders', name: 'Плечи', parentId: 'upper' },
  { id: 'arms', name: 'Руки', parentId: 'upper' },
  { id: 'biceps', name: 'Бицепс', parentId: 'arms' },
  { id: 'triceps', name: 'Трицепс', parentId: 'arms' },
  { id: 'forearms', name: 'Предплечья', parentId: 'arms' },
  { id: 'legs', name: 'Ноги' },
  { id: 'quads', name: 'Квадрицепс', parentId: 'legs' },
  { id: 'hamstrings', name: 'Бицепс бедра', parentId: 'legs' },
  { id: 'glutes', name: 'Ягодицы', parentId: 'legs' },
  { id: 'calves', name: 'Икры', parentId: 'legs' },
  { id: 'adductors', name: 'Приводящие', parentId: 'legs' },
  { id: 'core', name: 'Кор' },
  { id: 'abs', name: 'Пресс', parentId: 'core' },
  { id: 'obliques', name: 'Косые', parentId: 'core' },
  { id: 'lower_back', name: 'Поясница', parentId: 'core' }
] as const;

const equipmentCatalog = [
  { id: 'machine', name: 'Тренажёр' },
  { id: 'free_weight', name: 'Свободный вес' },
  { id: 'accessory', name: 'Инвентарь' },
  { id: 'none', name: 'Без оборудования' }
] as const;

export type MuscleGroup = (typeof muscleGroupCatalog)[number]['id'];

export type MuscleGroupOption = TagOption<MuscleGroup> & {
  readonly parentId?: MuscleGroup;
};

/** Дерево групп мышц плоским списком в порядке обхода: родитель стоит раньше вложенных групп. */
export const muscleGroups: readonly MuscleGroupOption[] = muscleGroupCatalog;

export type Equipment = (typeof equipmentCatalog)[number]['id'];

export type EquipmentOption = TagOption<Equipment>;

export const equipmentOptions: readonly EquipmentOption[] = equipmentCatalog;

/** Теги упражнения: поставленные группы без подразумеваемых родителей, оборудование и свои теги тренера. */
export type ExerciseTags = {
  readonly muscleGroups: readonly MuscleGroup[];
  readonly equipment: readonly Equipment[];
  readonly customTags: readonly string[];
};

export const noExerciseTags: ExerciseTags = { muscleGroups: [], equipment: [], customTags: [] };
