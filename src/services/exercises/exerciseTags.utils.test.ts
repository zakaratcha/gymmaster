import { describe, expect, it } from 'vitest';

import { type Equipment, equipmentOptions, type MuscleGroup, muscleGroups } from './exerciseTags.models.ts';
import { isEquipment, isMuscleGroup } from './exerciseTags.typeguards.ts';
import {
  cleanCustomTags,
  includesCustomTag,
  includesMuscleGroup,
  isEquipmentAllowed,
  resolveCustomTag,
  sortCustomTags,
  sortEquipment,
  sortMuscleGroups,
  toCustomTagKey,
  toggleEquipment
} from './exerciseTags.utils.ts';

describe('каталог', () => {
  it('содержит двадцать групп без повторов', () => {
    expect(muscleGroups).toHaveLength(20);
    expect(new Set(muscleGroups.map(group => group.id)).size).toBe(20);
  });

  it('ставит каждого родителя раньше вложенной группы', () => {
    const seen = new Set<MuscleGroup>();
    for (const group of muscleGroups) {
      if (group.parentId !== undefined) {
        expect(seen, group.id).toContain(group.parentId);
      }
      seen.add(group.id);
    }
  });

  it('содержит оборудование в заданном порядке', () => {
    expect(equipmentOptions.map(option => option.id)).toEqual(['machine', 'free_weight', 'accessory', 'none']);
  });
});

describe('isMuscleGroup, isEquipment', () => {
  it('узнают только коды своего каталога', () => {
    expect(isMuscleGroup('lower_back')).toBe(true);
    expect(isMuscleGroup('wings')).toBe(false);
    expect(isMuscleGroup('machine')).toBe(false);
    expect(isEquipment('none')).toBe(true);
    expect(isEquipment('Тренажёр')).toBe(false);
  });
});

describe('includesMuscleGroup', () => {
  it.each<[MuscleGroup[], MuscleGroup, boolean]>([
    [['biceps'], 'biceps', true],
    [['biceps'], 'arms', true],
    [['biceps'], 'upper', true],
    [['arms'], 'biceps', false],
    [['biceps'], 'legs', false],
    [['biceps'], 'triceps', false],
    [['quads', 'lats'], 'back', true],
    [[], 'upper', false]
  ])('%j, «%s» — %s', (groups, wanted, expected) => {
    expect(includesMuscleGroup(groups, wanted)).toBe(expected);
  });
});

describe('isEquipmentAllowed', () => {
  it.each<[Equipment[], boolean]>([
    [[], true],
    [['none'], true],
    [['none', 'none'], true],
    [['machine', 'free_weight', 'accessory'], true],
    [['none', 'machine'], false],
    [['accessory', 'none'], false]
  ])('%j — %s', (equipment, expected) => {
    expect(isEquipmentAllowed(equipment)).toBe(expected);
  });
});

describe('toggleEquipment', () => {
  it.each<[Equipment[], Equipment, Equipment[]]>([
    [[], 'machine', ['machine']],
    [['accessory'], 'machine', ['machine', 'accessory']],
    [['machine', 'accessory'], 'machine', ['accessory']],
    [['machine', 'free_weight'], 'none', ['none']],
    [['none'], 'accessory', ['accessory']],
    [['none'], 'none', []]
  ])('%j и «%s» — %j', (equipment, value, expected) => {
    expect(toggleEquipment(equipment, value)).toEqual(expected);
  });

  it('не меняет исходный список', () => {
    const equipment: Equipment[] = ['machine'];
    toggleEquipment(equipment, 'none');
    expect(equipment).toEqual(['machine']);
  });
});

describe('sortMuscleGroups, sortEquipment', () => {
  it('возвращают порядок каталога без повторов', () => {
    expect(sortMuscleGroups(['glutes', 'biceps', 'quads', 'glutes', 'upper'])).toEqual([
      'upper',
      'biceps',
      'quads',
      'glutes'
    ]);
    expect(sortEquipment(['accessory', 'free_weight', 'accessory'])).toEqual(['free_weight', 'accessory']);
  });

  it('пустой список оставляют пустым', () => {
    expect(sortMuscleGroups([])).toEqual([]);
    expect(sortEquipment([])).toEqual([]);
  });
});

describe('toCustomTagKey', () => {
  it('не различает регистр и пробелы по краям', () => {
    expect(toCustomTagKey(' Резинка ')).toBe(toCustomTagKey('резинка'));
  });

  it('различает пробелы внутри и «ё» с «е»', () => {
    expect(toCustomTagKey('с  резинкой')).not.toBe(toCustomTagKey('с резинкой'));
    expect(toCustomTagKey('ёлка')).not.toBe(toCustomTagKey('елка'));
  });
});

describe('includesCustomTag', () => {
  it('находит тег по ключу', () => {
    expect(includesCustomTag(['дом', 'Резинка'], ' резинка ')).toBe(true);
    expect(includesCustomTag(['дом'], 'Резинка')).toBe(false);
    expect(includesCustomTag([], 'Резинка')).toBe(false);
  });
});

describe('cleanCustomTags', () => {
  it('убирает крайние пробелы, пустые теги и повторы, оставляя первое написание', () => {
    expect(cleanCustomTags([' Резинка ', 'резинка', '', '  ', 'дом', 'РЕЗИНКА'])).toEqual(['Резинка', 'дом']);
  });

  it('пустой список оставляет пустым', () => {
    expect(cleanCustomTags([])).toEqual([]);
  });
});

describe('resolveCustomTag', () => {
  it('возвращает известное написание', () => {
    expect(resolveCustomTag(['дом', 'Резинка'], ' РЕЗИНКА ')).toBe('Резинка');
  });

  it('возвращает новый тег без пробелов по краям', () => {
    expect(resolveCustomTag(['дом'], ' Резинка ')).toBe('Резинка');
  });

  it.each(['', ' '.repeat(3)])('для пустого ввода %j тега нет', input => {
    expect(resolveCustomTag(['дом'], input)).toBeUndefined();
  });
});

describe('sortCustomTags', () => {
  it('сортирует по-русски и не меняет исходный список', () => {
    const tags = ['ёлка', 'Резинка', 'дом'];
    expect(sortCustomTags(tags)).toEqual(['дом', 'ёлка', 'Резинка']);
    expect(tags).toEqual(['ёлка', 'Резинка', 'дом']);
  });
});
