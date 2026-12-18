import type { NamedItem } from './collation.models.ts';

const nameCollator = new Intl.Collator('ru');

/**
 * Сравнивает имена по-русски: регистр и «ё»/«е» различаются только на последнем уровне,
 * поэтому такие имена стоят рядом. При прочих равных строчная раньше заглавной, «е» раньше «ё».
 */
export function compareNames(left: string, right: string): number {
  return nameCollator.compare(left, right);
}

/** Новый массив по `compareNames(name)`, при полностью равных именах — по `id`. Входной массив не меняется. */
export function sortByName<T extends NamedItem>(items: readonly T[]): T[] {
  const sorted = [...items];
  sorted.sort((left, right) => compareNames(left.name, right.name) || compareIds(left.id, right.id));
  return sorted;
}

function compareIds(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}
