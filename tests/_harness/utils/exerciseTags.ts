import type { DataTable } from '@cucumber/cucumber';

import type { ExerciseTags } from '../../../src/services/exercises/exerciseTags.models';

type TagLists = Readonly<Record<keyof ExerciseTags, readonly string[]>>;

/** Список значений через запятую; пустая строка — пустой список. */
export function parseTagList(text: string): readonly string[] {
  return text
    .split(',')
    .map(item => item.trim())
    .filter(item => item.length > 0);
}

/** Все три списка тегов из таблицы «поле | значения через запятую»; поле, которого в ней нет, — пустой список. */
export function parseTagsTable(table: DataTable): TagLists {
  const values = table.rowsHash();
  const unknown = Object.keys(values).filter(key => !['muscleGroups', 'equipment', 'customTags'].includes(key));
  if (unknown.length > 0) {
    throw new Error(`Неизвестные поля тегов: ${unknown.join(', ')}`);
  }

  return {
    muscleGroups: parseTagList(values.muscleGroups ?? ''),
    equipment: parseTagList(values.equipment ?? ''),
    customTags: parseTagList(values.customTags ?? '')
  };
}
