import { describe, expect, it } from 'vitest';

import { type ExerciseFilter, noExerciseFilter } from './exerciseFilter.models.ts';
import {
  clearFilterTags,
  collectCustomTags,
  countFilterTags,
  filterExercises,
  isExerciseFilterActive,
  keepOfferedCustomTags
} from './exerciseFilter.utils.ts';
import { defaultMeasures } from './exerciseMeasures.models.ts';
import type { Exercise } from './exercises.models.ts';
import { type ExerciseTags, noExerciseTags } from './exerciseTags.models.ts';

function exercise(name: string, tags: Partial<ExerciseTags> = {}, archivedAt?: string): Exercise {
  return {
    id: name,
    name,
    used: false,
    measures: defaultMeasures,
    ...noExerciseTags,
    ...tags,
    ...(archivedAt === undefined ? {} : { archivedAt })
  };
}

function filter(fields: Partial<ExerciseFilter>): ExerciseFilter {
  return { ...noExerciseFilter, ...fields };
}

function namesOf(exercises: readonly Exercise[], fields: Partial<ExerciseFilter>): string[] {
  return filterExercises(exercises, filter(fields)).map(item => item.name);
}

describe('filterExercises', () => {
  it.each(['', ' '.repeat(3)])('без тегов и с поиском «%s» возвращает весь список в том же порядке', query => {
    const exercises = [exercise('Тяга', { muscleGroups: ['back'] }), exercise('Жим'), exercise('Присед')];
    expect(filterExercises(exercises, filter({ query }))).toEqual(exercises);
  });

  it('пустой список остаётся пустым', () => {
    expect(namesOf([], { query: 'жим', muscleGroups: ['chest'] })).toEqual([]);
  });

  it('внутри каждого поля хватает одного совпадения, порядок списка сохраняется', () => {
    const exercises = [
      exercise('Тяга', { muscleGroups: ['back'], equipment: ['machine'], customTags: ['Дом'] }),
      exercise('Присед', { muscleGroups: ['quads'], equipment: ['accessory'], customTags: ['Улица'] }),
      exercise('Жим', { muscleGroups: ['chest'], equipment: ['free_weight'], customTags: ['Резинка'] })
    ];
    expect(namesOf(exercises, { muscleGroups: ['chest', 'back'] })).toEqual(['Тяга', 'Жим']);
    expect(namesOf(exercises, { equipment: ['free_weight', 'machine'] })).toEqual(['Тяга', 'Жим']);
    expect(namesOf(exercises, { customTags: ['Резинка', 'Дом'] })).toEqual(['Тяга', 'Жим']);
  });

  it('между полями нужны совпадения в каждом', () => {
    const exercises = [
      exercise('Жим', { muscleGroups: ['chest'], equipment: ['free_weight'], customTags: ['Дом'] }),
      exercise('Жим сидя', { muscleGroups: ['chest'], equipment: ['machine'], customTags: ['Дом'] }),
      exercise('Разводка', { muscleGroups: ['chest'], equipment: ['free_weight'] }),
      exercise('Присед', { muscleGroups: ['legs'], equipment: ['free_weight'], customTags: ['Дом'] })
    ];
    expect(namesOf(exercises, { muscleGroups: ['chest'], equipment: ['free_weight'], customTags: ['Дом'] })).toEqual([
      'Жим'
    ]);
  });

  it('группа находит вложенные группы всех уровней, но не родителя', () => {
    const exercises = [
      exercise('Сгибания', { muscleGroups: ['biceps'] }),
      exercise('Махи', { muscleGroups: ['arms'] }),
      exercise('Присед', { muscleGroups: ['quads'] })
    ];
    expect(namesOf(exercises, { muscleGroups: ['arms'] })).toEqual(['Сгибания', 'Махи']);
    expect(namesOf(exercises, { muscleGroups: ['upper'] })).toEqual(['Сгибания', 'Махи']);
    expect(namesOf(exercises, { muscleGroups: ['biceps'] })).toEqual(['Сгибания']);
  });

  it('упражнение без тегов скрывает любой выбранный тег, а поиск находит', () => {
    const exercises = [exercise('Планка')];
    expect(namesOf(exercises, { muscleGroups: ['core'] })).toEqual([]);
    expect(namesOf(exercises, { equipment: ['none'] })).toEqual([]);
    expect(namesOf(exercises, { customTags: ['Дом'] })).toEqual([]);
    expect(namesOf(exercises, { query: 'план' })).toEqual(['Планка']);
  });

  it('«Без оборудования» сочетается с другим оборудованием', () => {
    const exercises = [
      exercise('Отжимания', { equipment: ['none'] }),
      exercise('Разгибания', { equipment: ['machine'] }),
      exercise('Присед', { equipment: ['free_weight'] })
    ];
    expect(namesOf(exercises, { equipment: ['machine', 'none'] })).toEqual(['Отжимания', 'Разгибания']);
  });

  it('свой тег сравнивается без регистра и пробелов по краям', () => {
    const exercises = [exercise('Тяга', { customTags: ['Резинка'] }), exercise('Жим', { customTags: ['Дом'] })];
    expect(namesOf(exercises, { customTags: [' РЕЗИНКА '] })).toEqual(['Тяга']);
  });

  it('поиск сочетается с тегами и не различает написание', () => {
    const exercises = [
      exercise('Жим лёжа', { muscleGroups: ['chest'] }),
      exercise('Жим стоя', { muscleGroups: ['shoulders'] }),
      exercise('Разводка', { muscleGroups: ['chest'] })
    ];
    expect(namesOf(exercises, { query: 'жим', muscleGroups: ['chest'] })).toEqual(['Жим лёжа']);
    expect(namesOf(exercises, { query: ' ЖИМ  лежа ' })).toEqual(['Жим лёжа']);
  });

  it('архивные упражнения отбирает по тем же правилам', () => {
    const archived = exercise('Жим', { muscleGroups: ['chest'] }, '2026-01-01T00:00:00.000Z');
    expect(filterExercises([archived, exercise('Присед')], filter({ muscleGroups: ['chest'] }))).toEqual([archived]);
  });
});

describe('countFilterTags', () => {
  it('складывает теги всех полей и не считает поиск', () => {
    expect(countFilterTags(filter({ query: 'жим' }))).toBe(0);
    expect(
      countFilterTags(filter({ muscleGroups: ['chest', 'back'], equipment: ['none'], customTags: ['Дом', 'Зал'] }))
    ).toBe(5);
  });
});

describe('isExerciseFilterActive', () => {
  it.each<[Partial<ExerciseFilter>, boolean]>([
    [{}, false],
    [{ query: ' '.repeat(3) }, false],
    [{ query: ' ж ' }, true],
    [{ muscleGroups: ['chest'] }, true],
    [{ equipment: ['none'] }, true],
    [{ customTags: ['Дом'] }, true]
  ])('%j — %s', (fields, expected) => {
    expect(isExerciseFilterActive(filter(fields))).toBe(expected);
  });
});

describe('clearFilterTags', () => {
  it('снимает все теги и оставляет поиск', () => {
    expect(
      clearFilterTags({ query: 'жим ', muscleGroups: ['chest'], equipment: ['machine'], customTags: ['Дом'] })
    ).toEqual({ query: 'жим ', muscleGroups: [], equipment: [], customTags: [] });
  });
});

describe('keepOfferedCustomTags', () => {
  it('снимает только свои теги, которых нет среди предложенных', () => {
    const value = filter({
      query: 'жим',
      muscleGroups: ['chest'],
      equipment: ['none'],
      customTags: ['Дом', 'Резинка']
    });
    expect(keepOfferedCustomTags(value, ['дом', 'Зал'])).toEqual({ ...value, customTags: ['Дом'] });
    expect(keepOfferedCustomTags(value, [])).toEqual({ ...value, customTags: [] });
    expect(keepOfferedCustomTags(value, ['Дом', 'Резинка'])).toEqual(value);
  });
});

describe('collectCustomTags', () => {
  it('собирает различные теги рабочих и архивных упражнений по алфавиту', () => {
    const exercises = [
      exercise('Тяга', { customTags: ['Резинка', 'дом'] }),
      exercise('Жим', { customTags: ['Ёлка', 'Дом'] }, '2026-01-01T00:00:00.000Z'),
      exercise('Присед')
    ];
    expect(collectCustomTags(exercises)).toEqual(['дом', 'Ёлка', 'Резинка']);
  });

  it('без тегов возвращает пустой список', () => {
    expect(collectCustomTags([exercise('Присед')])).toEqual([]);
  });
});
