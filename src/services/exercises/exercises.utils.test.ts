import { describe, expect, it } from 'vitest';

import type { Exercise } from './exercises.models.ts';
import {
  cleanExerciseName,
  filterExercisesBySearch,
  findExerciseByName,
  normalizeExerciseName,
  selectExercises
} from './exercises.utils.ts';
import { noExerciseTags } from './exerciseTags.models.ts';

const squat: Exercise = { id: '1', name: 'Присед', used: false, ...noExerciseTags };
const bench: Exercise = { id: '2', name: 'Жим лёжа', notes: 'после тяги', used: false, ...noExerciseTags };
const deadlift: Exercise = { id: '3', name: 'Тяга становая', used: false, ...noExerciseTags };
const romanian: Exercise = {
  id: '4',
  name: 'Тяга румынская',
  archivedAt: '2026-01-01T00:00:00.000Z',
  used: false,
  ...noExerciseTags
};

const catalog = [squat, bench, deadlift, romanian];

describe('filterExercisesBySearch', () => {
  it.each(['', ' '.repeat(3)])('returns a copy of the whole list for query %j', query => {
    const result = filterExercisesBySearch(catalog, query);

    expect(result).toEqual(catalog);
    expect(result).not.toBe(catalog);
  });

  it('matches a part of the name ignoring case and outer spaces', () => {
    expect(filterExercisesBySearch(catalog, ' ТЯГА ')).toEqual([deadlift, romanian]);
    expect(filterExercisesBySearch(catalog, 'ано')).toEqual([deadlift]);
  });

  it('does not search in notes', () => {
    expect(filterExercisesBySearch(catalog, 'после')).toEqual([]);
  });

  it('does not distinguish «е» in the query from «ё» in the name', () => {
    expect(filterExercisesBySearch(catalog, 'лежа')).toEqual([bench]);
    expect(filterExercisesBySearch(catalog, 'ЛЕЖА')).toEqual([bench]);
  });

  it('does not distinguish «ё» in the query from «е» in the name', () => {
    const extension: Exercise = { id: '10', name: 'Разгибания лежа', used: false, ...noExerciseTags };

    expect(filterExercisesBySearch([squat, extension], 'лёжа')).toEqual([extension]);
    expect(filterExercisesBySearch([squat, extension], 'ЛЁЖА')).toEqual([extension]);
  });

  it('ignores extra whitespace in the query', () => {
    expect(filterExercisesBySearch(catalog, 'жим  лёжа')).toEqual([bench]);
    expect(filterExercisesBySearch(catalog, ' \t жим \n лежа ')).toEqual([bench]);
  });

  it('ignores extra whitespace in the name', () => {
    const spaced: Exercise = { id: '11', name: '  Тяга \t  сумо ', used: false, ...noExerciseTags };

    expect(filterExercisesBySearch([squat, spaced], 'тяга сумо')).toEqual([spaced]);
  });

  it('keeps the order of the list', () => {
    expect(filterExercisesBySearch([romanian, bench, deadlift], 'тяга')).toEqual([romanian, deadlift]);
  });
});

describe('selectExercises', () => {
  it('selects working exercises for an empty or blank query', () => {
    expect(selectExercises(catalog, false, '')).toEqual([squat, bench, deadlift]);
    expect(selectExercises(catalog, false, '  ')).toEqual([squat, bench, deadlift]);
  });

  it('selects archived exercises for an empty query', () => {
    expect(selectExercises(catalog, true, '')).toEqual([romanian]);
  });

  it('applies the search within the selected part', () => {
    expect(selectExercises(catalog, false, 'тяга')).toEqual([deadlift]);
    expect(selectExercises(catalog, true, 'ТЯГА')).toEqual([romanian]);
    expect(selectExercises(catalog, true, 'присед')).toEqual([]);
  });
});

describe('cleanExerciseName', () => {
  it('removes outer whitespace', () => {
    expect(cleanExerciseName(' \t Присед \n ')).toBe('Присед');
  });

  it('collapses runs of whitespace into one space', () => {
    expect(cleanExerciseName('Жим   узким  хватом')).toBe('Жим узким хватом');
  });

  it('turns tabs and line breaks into a space', () => {
    expect(cleanExerciseName('Жим\tузким\r\nхватом')).toBe('Жим узким хватом');
  });

  it.each(['', ' '.repeat(3), ' \t\n '])('returns an empty string for %j', name => {
    expect(cleanExerciseName(name)).toBe('');
  });

  it('keeps case, «ё» and other characters', () => {
    expect(cleanExerciseName('Жим ЛЁЖА (узким), 30°')).toBe('Жим ЛЁЖА (узким), 30°');
  });
});

describe('normalizeExerciseName', () => {
  it('ignores case and outer spaces', () => {
    expect(normalizeExerciseName('  ПрИсЕд  ')).toBe('присед');
  });

  it('collapses runs of whitespace into one space', () => {
    expect(normalizeExerciseName('жим   узким \t\n хватом')).toBe('жим узким хватом');
  });

  it('treats «ё» and «Ё» as «е»', () => {
    expect(normalizeExerciseName('Жим лёжа')).toBe('жим лежа');
    expect(normalizeExerciseName('ЁЛКА ёж')).toBe('елка еж');
  });

  it('returns an empty string for a blank name', () => {
    expect(normalizeExerciseName(' \t ')).toBe('');
  });
});

describe('findExerciseByName', () => {
  it('returns nothing without an equal name', () => {
    expect(findExerciseByName(catalog, 'Тяга')).toBeUndefined();
    expect(findExerciseByName([], 'Присед')).toBeUndefined();
  });

  it('matches normalized names', () => {
    expect(findExerciseByName(catalog, '  ЖИМ \t лежа ')).toBe(bench);
  });

  it('prefers a working exercise over an archived one listed earlier', () => {
    const archived: Exercise = {
      id: '5',
      name: 'Гакк-присед',
      archivedAt: '2026-01-01T00:00:00.000Z',
      used: false,
      ...noExerciseTags
    };
    const working: Exercise = { id: '6', name: 'гакк-присед', used: false, ...noExerciseTags };

    expect(findExerciseByName([archived, working], 'Гакк-присед')).toBe(working);
  });

  it('returns the first of several working matches', () => {
    const twin: Exercise = { id: '7', name: 'присед', used: false, ...noExerciseTags };

    expect(findExerciseByName([squat, twin], 'Присед')).toBe(squat);
  });

  it('returns the first archived exercise when there is no working one', () => {
    const twin: Exercise = {
      id: '8',
      name: 'тяга румынская',
      archivedAt: '2026-02-01T00:00:00.000Z',
      used: false,
      ...noExerciseTags
    };

    expect(findExerciseByName([squat, romanian, twin], 'Тяга румынская')).toBe(romanian);
  });

  it.each(['', ' '.repeat(3)])('returns nothing for a blank name %j', name => {
    expect(findExerciseByName([{ id: '9', name: ' ', used: false, ...noExerciseTags }], name)).toBeUndefined();
  });
});
