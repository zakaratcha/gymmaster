import { describe, expect, it } from 'vitest';

import type { NamedItem } from './collation.models.ts';
import { compareNames, sortByName } from './collation.utils.ts';

function names(items: readonly NamedItem[]): string[] {
  return items.map(item => item.name);
}

function sortNames(values: readonly string[]): string[] {
  return values.toSorted(compareNames);
}

describe('compareNames', () => {
  it('не даёт регистру менять место имени', () => {
    expect(sortNames(['жим стоя', 'Ягодичный мост', 'Армейский жим'])).toEqual([
      'Армейский жим',
      'жим стоя',
      'Ягодичный мост'
    ]);
    expect(sortNames(['борис', 'Алексей', 'вера'])).toEqual(['Алексей', 'борис', 'вера']);
  });

  it('ставит «ё» рядом с «е»', () => {
    expect(sortNames(['Ягодичный мост', 'Жим лежа узко', 'Жим лёжа', 'жим стоя'])).toEqual([
      'Жим лёжа',
      'Жим лежа узко',
      'жим стоя',
      'Ягодичный мост'
    ]);
    expect(sortNames(['Ёлкина Анна', 'Жуков', 'Егоров Иван', 'Дмитриев'])).toEqual([
      'Дмитриев',
      'Егоров Иван',
      'Ёлкина Анна',
      'Жуков'
    ]);
  });

  it('при прочих равных ставит «е» раньше «ё» и строчную раньше заглавной', () => {
    expect(compareNames('Жим лежа', 'Жим лёжа')).toBeLessThan(0);
    expect(compareNames('Жим лёжа', 'Жим лежа')).toBeGreaterThan(0);
    expect(compareNames('жим', 'Жим')).toBeLessThan(0);
    expect(compareNames('Жим', 'жим')).toBeGreaterThan(0);
    expect(sortNames(['Жим лёжа', 'жим лёжа', 'Жим лежа', 'жим лежа'])).toEqual([
      'жим лежа',
      'Жим лежа',
      'жим лёжа',
      'Жим лёжа'
    ]);
  });

  it('ставит префикс раньше более длинного имени', () => {
    expect(compareNames('Жим', 'Жим лёжа')).toBeLessThan(0);
    expect(compareNames('Жим лёжа', 'Жим')).toBeGreaterThan(0);
  });

  it('ставит цифры раньше букв', () => {
    expect(sortNames(['Тяга', '3 подхода', 'Армейский жим', '1 разминка'])).toEqual([
      '1 разминка',
      '3 подхода',
      'Армейский жим',
      'Тяга'
    ]);
  });

  it('возвращает 0 только для полностью равных имён', () => {
    expect(compareNames('Жим лёжа', 'Жим лёжа')).toBe(0);
    expect(compareNames('Жим лёжа', 'жим лёжа')).not.toBe(0);
    expect(compareNames('Жим лёжа', 'Жим лежа')).not.toBe(0);
  });
});

describe('sortByName', () => {
  it('упорядочивает записи по имени через compareNames', () => {
    const items: NamedItem[] = [
      { id: '1', name: 'жим стоя' },
      { id: '2', name: 'Ягодичный мост' },
      { id: '3', name: 'Жим лежа узко' },
      { id: '4', name: 'Жим лёжа' },
      { id: '5', name: '1 разминка' },
      { id: '6', name: 'Жим' }
    ];

    expect(names(sortByName(items))).toEqual([
      '1 разминка',
      'Жим',
      'Жим лёжа',
      'Жим лежа узко',
      'жим стоя',
      'Ягодичный мост'
    ]);
  });

  it('упорядочивает записи с полностью равными именами по id', () => {
    const items: NamedItem[] = [
      { id: 'c', name: 'Тяга' },
      { id: 'a', name: 'Тяга' },
      { id: 'b', name: 'Армейский жим' },
      { id: 'b', name: 'Тяга' }
    ];

    expect(sortByName(items)).toEqual([
      { id: 'b', name: 'Армейский жим' },
      { id: 'a', name: 'Тяга' },
      { id: 'b', name: 'Тяга' },
      { id: 'c', name: 'Тяга' }
    ]);
    expect(sortByName(items.toReversed())).toEqual(sortByName(items));
  });

  it('ставит имена, различающиеся регистром и «ё», по имени, а не по id', () => {
    const items: NamedItem[] = [
      { id: 'a', name: 'Жим лёжа' },
      { id: 'b', name: 'жим лежа' }
    ];

    expect(names(sortByName(items))).toEqual(['жим лежа', 'Жим лёжа']);
  });

  it('сохраняет поля и тип записей', () => {
    const items = [
      { id: '2', name: 'Тяга', archivedAt: '2026-01-01' },
      { id: '1', name: 'Армейский жим', archivedAt: undefined }
    ];

    expect(sortByName(items)).toEqual([items[1], items[0]]);
  });

  it('возвращает новый массив и не меняет входной', () => {
    const items: readonly NamedItem[] = Object.freeze([
      { id: '2', name: 'Тяга' },
      { id: '1', name: 'Армейский жим' }
    ]);

    const sorted = sortByName(items);

    expect(sorted).not.toBe(items);
    expect(names(items)).toEqual(['Тяга', 'Армейский жим']);
    expect(names(sorted)).toEqual(['Армейский жим', 'Тяга']);
  });

  it('возвращает пустой массив для пустого списка', () => {
    const items: readonly NamedItem[] = [];
    const sorted = sortByName(items);

    expect(sorted).toEqual([]);
    expect(sorted).not.toBe(items);
  });
});
