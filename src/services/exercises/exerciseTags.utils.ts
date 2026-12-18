import { compareNames } from '../util/collation.utils.ts';
import { type Equipment, equipmentOptions, type MuscleGroup, muscleGroups } from './exerciseTags.models.ts';

/** Среди групп есть `wanted` или вложенная в неё группа любого уровня: «Бицепс» означает и «Руки», и «Верх». */
export function includesMuscleGroup(groups: readonly MuscleGroup[], wanted: MuscleGroup): boolean {
  return groups.some(group => {
    let current: MuscleGroup | undefined = group;
    while (current !== undefined && current !== wanted) {
      current = findParentGroup(current);
    }

    return current === wanted;
  });
}

function findParentGroup(id: MuscleGroup): MuscleGroup | undefined {
  return muscleGroups.find(group => group.id === id)?.parentId;
}

/** «Без оборудования» не сочетается с другим оборудованием. */
export function isEquipmentAllowed(equipment: readonly Equipment[]): boolean {
  return !equipment.includes('none') || equipment.every(value => value === 'none');
}

/** Выбор после нажатия на `value`: «Без оборудования» снимает остальное, остальное снимает «Без оборудования». */
export function toggleEquipment(equipment: readonly Equipment[], value: Equipment): Equipment[] {
  if (equipment.includes(value)) {
    return equipment.filter(item => item !== value);
  }
  if (value === 'none') {
    return ['none'];
  }

  return sortEquipment([...equipment.filter(item => item !== 'none'), value]);
}

/** Группы в порядке каталога без повторов. */
export function sortMuscleGroups(groups: readonly MuscleGroup[]): MuscleGroup[] {
  return muscleGroups.map(group => group.id).filter(id => groups.includes(id));
}

/** Оборудование в порядке каталога без повторов. */
export function sortEquipment(equipment: readonly Equipment[]): Equipment[] {
  return equipmentOptions.map(option => option.id).filter(id => equipment.includes(id));
}

/** Ключ сравнения своих тегов: без регистра и пробелов по краям. */
export function toCustomTagKey(tag: string): string {
  return tag.trim().toLowerCase();
}

export function includesCustomTag(tags: readonly string[], wanted: string): boolean {
  const key = toCustomTagKey(wanted);
  return tags.some(tag => toCustomTagKey(tag) === key);
}

/** Свои теги без пробелов по краям и без пустых; из одинаковых остаётся первый. */
export function cleanCustomTags(tags: readonly string[]): string[] {
  const tagsByKey = new Map<string, string>();
  for (const tag of tags) {
    const key = toCustomTagKey(tag);
    if (key.length > 0 && !tagsByKey.has(key)) {
      tagsByKey.set(key, tag.trim());
    }
  }

  return [...tagsByKey.values()];
}

/** Написание тега: уже известное, иначе введённое без пробелов по краям; у пустого ввода тега нет. */
export function resolveCustomTag(knownTags: readonly string[], input: string): string | undefined {
  const key = toCustomTagKey(input);
  if (key.length === 0) {
    return undefined;
  }

  return knownTags.find(tag => toCustomTagKey(tag) === key) ?? input.trim();
}

/** Свои теги по алфавиту по-русски. */
export function sortCustomTags(tags: readonly string[]): string[] {
  const sorted = [...tags];
  sorted.sort(compareNames);
  return sorted;
}
