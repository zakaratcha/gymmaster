import { isObservableProp } from 'mobx';
import { describe, expect, it } from 'vitest';

import { defaultMeasures } from '../services/exercises/exerciseMeasures.models.ts';
import type { Exercise } from '../services/exercises/exercises.models.ts';
import { noExerciseTags } from '../services/exercises/exerciseTags.models.ts';
import { ExerciseCatalogStore } from './exerciseCatalog.store.ts';

const bench: Exercise = { id: '1', name: 'Жим', used: false, measures: defaultMeasures, ...noExerciseTags };
const row: Exercise = { id: '2', name: 'Тяга', used: false, measures: defaultMeasures, ...noExerciseTags };
const squat: Exercise = { id: '3', name: 'Присед', used: false, measures: defaultMeasures, ...noExerciseTags };
const tree: Exercise = { id: '4', name: 'Ёлочка', used: false, measures: defaultMeasures, ...noExerciseTags };

function createStore(...exercises: readonly Exercise[]): ExerciseCatalogStore {
  const store = new ExerciseCatalogStore();
  store.set(exercises);
  return store;
}

describe('ExerciseCatalogStore', () => {
  it('до загрузки пустой и не устаревший, поля наблюдаемые', () => {
    const store = new ExerciseCatalogStore();

    expect(store.exercises).toEqual([]);
    expect(store.stale).toBe(false);
    expect(isObservableProp(store, 'exercises')).toBe(true);
    expect(isObservableProp(store, 'stale')).toBe(true);
  });

  it('set заменяет справочник целиком', () => {
    const store = createStore(bench, row);

    store.set([squat]);

    expect(store.exercises).toEqual([squat]);
  });

  it('upsert ставит новое упражнение по алфавиту по-русски', () => {
    const store = createStore(bench, row);

    store.upsert(squat);
    store.upsert(tree);

    expect(store.exercises).toEqual([tree, bench, squat, row]);
  });

  it('upsert заменяет упражнение с тем же id', () => {
    const archived: Exercise = { ...squat, archivedAt: '2026-01-01T00:00:00.000Z' };
    const store = createStore(bench, archived, row);

    store.upsert(squat);

    expect(store.exercises).toEqual([bench, squat, row]);
  });

  it('upsert переставляет переименованное упражнение', () => {
    const store = createStore(bench, squat, row);

    store.upsert({ ...bench, name: 'Становая' });

    expect(store.exercises.map(({ name }) => name)).toEqual(['Присед', 'Становая', 'Тяга']);
  });

  it('upsert не меняет прежний массив', () => {
    const loaded = [bench, row];
    const store = createStore();
    store.set(loaded);

    store.upsert(squat);

    expect(loaded).toEqual([bench, row]);
  });

  it('stale ставит markStale, снимает только set', () => {
    const store = createStore(bench);

    store.markStale();
    expect(store.stale).toBe(true);

    store.upsert(squat);
    expect(store.stale).toBe(true);

    store.set([bench, squat]);
    expect(store.stale).toBe(false);
  });
});
