import { afterEach, describe, expect, it, vi } from 'vitest';

import { defaultMeasures } from '../exercises/exerciseMeasures.models.ts';
import { time, weightRepsDraft, weightRepsValues } from '../setValues/setValues.fixtures.ts';
import type { DraftExercise } from './workoutFact.models.ts';
import { readWorkoutFactBackup, removeLegacyRestStorage, saveWorkoutFactBackup } from './workoutSessions.service.ts';

/** `sessionStorage` в памяти: `key(i)` идёт по живому порядку ключей, как в браузере. */
class MemoryStorage {
  readonly items = new Map<string, string>();

  constructor(keys: readonly string[] = []) {
    for (const key of keys) {
      this.items.set(key, '{}');
    }
  }

  get length(): number {
    return this.items.size;
  }

  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }
}

/** Хранилище, которое бросает на любом доступе, как `sessionStorage` в закрытом режиме браузера. */
class BrokenStorage {
  get length(): number {
    throw new Error('Хранилище недоступно');
  }

  key(): string | null {
    throw new Error('Хранилище недоступно');
  }

  removeItem(): void {
    throw new Error('Хранилище недоступно');
  }
}

function stubStorage(keys: readonly string[]): MemoryStorage {
  const storage = new MemoryStorage(keys);
  vi.stubGlobal('sessionStorage', storage);
  return storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('removeLegacyRestStorage', () => {
  it('удаляет все ключи с префиксом, в том числе три подряд', () => {
    const storage = stubStorage([
      'gymmaster:workoutRest:session-1',
      'gymmaster:workoutRest:session-2',
      'gymmaster:workoutRest:session-3',
      'gymmaster:workoutFocus:session-1',
      'gymmaster:workoutRest:session-4'
    ]);

    removeLegacyRestStorage();

    expect([...storage.items.keys()]).toEqual(['gymmaster:workoutFocus:session-1']);
  });

  it('не трогает другие ключи приложения и чужие ключи', () => {
    const storage = stubStorage([
      'gymmaster:workoutFocus:session-1',
      'gymmaster:workoutRest:session-1',
      'gymmaster:workoutFact:session-1',
      'other-app:workoutRest:session-1',
      'theme'
    ]);

    removeLegacyRestStorage();

    expect([...storage.items.keys()]).toEqual([
      'gymmaster:workoutFocus:session-1',
      'gymmaster:workoutFact:session-1',
      'other-app:workoutRest:session-1',
      'theme'
    ]);
  });

  it('без записей ничего не делает', () => {
    const empty = stubStorage([]);
    removeLegacyRestStorage();
    expect(empty.items.size).toBe(0);

    const others = stubStorage(['gymmaster:workoutFocus:session-1', 'theme']);
    removeLegacyRestStorage();
    expect([...others.items.keys()]).toEqual(['gymmaster:workoutFocus:session-1', 'theme']);
  });

  it('при хранилище, которое бросает на доступе, не бросает', () => {
    vi.stubGlobal('sessionStorage', new BrokenStorage());

    expect(() => {
      removeLegacyRestStorage();
    }).not.toThrow();
  });
});

describe('readWorkoutFactBackup', () => {
  const BACKUP_KEY = 'gymmaster:workoutFact:session-1';
  const draft: DraftExercise = {
    exerciseId: 'squat',
    exerciseName: 'Присед',
    measures: [...defaultMeasures, time],
    sets: [
      {
        key: 's1',
        id: 's1',
        values: { ...weightRepsDraft('8', ''), time: '60' },
        status: 'pending',
        target: { values: weightRepsValues(8, null) }
      },
      { key: 'n1', values: weightRepsDraft('6', '70'), status: 'done', target: null }
    ]
  };

  it('сохранённая копия читается целиком', () => {
    stubStorage([]);

    saveWorkoutFactBackup('session-1', { drafts: [draft] });

    expect(readWorkoutFactBackup('session-1')).toEqual({ drafts: [draft] });
  });

  it.each([
    [
      'прежняя версия с повторами и весом',
      {
        exerciseId: 'squat',
        exerciseName: 'Присед',
        sets: [{ key: 's1', id: 's1', reps: '8', weightKg: '80', status: 'pending', target: { reps: 8, weightKg: 80 } }]
      }
    ],
    ['нет мер упражнения', { ...draft, measures: undefined }],
    ['значение не строка', { ...draft, sets: [{ ...draft.sets[0], values: { reps: 8 } }] }],
    ['цель прежней версии', { ...draft, sets: [{ ...draft.sets[0], target: { reps: 8, weightKg: 80 } }] }]
  ])('отбрасывается: %s', (_name, stored) => {
    const storage = stubStorage([]);
    storage.setItem(BACKUP_KEY, JSON.stringify({ drafts: [stored] }));

    expect(readWorkoutFactBackup('session-1')).toBeNull();
  });
});
