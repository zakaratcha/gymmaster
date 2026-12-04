import { isObservableProp, reaction } from 'mobx';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WORKOUT_REST_TICK_MS } from '../services/workoutSessions/workoutRest.models.ts';
import { WorkoutRestStore, type WorkoutRestTimers } from './workoutRest.store.ts';

const KEY_PREFIX = 'gymmaster:workoutRest:';

class MemoryStorage {
  readonly items = new Map<string, string>();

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

/** Фиктивные часы и интервал: время двигает только `advance`. */
class FakeTime {
  time = 1_000_000;
  started = 0;
  private callback?: () => void;
  private period = 0;
  private nextAt = 0;

  readonly clock = (): number => this.time;

  readonly timers: WorkoutRestTimers = {
    setInterval: (callback, ms) => {
      this.started += 1;
      this.callback = callback;
      this.period = ms;
      this.nextAt = this.time + ms;
      return 1;
    },
    clearInterval: () => {
      this.callback = undefined;
    }
  };

  get running(): boolean {
    return this.callback !== undefined;
  }

  /** Сдвигает время; идущий интервал срабатывает в каждой своей точке. */
  advance(ms: number): void {
    const end = this.time + ms;
    while (this.callback !== undefined && this.nextAt <= end) {
      this.time = this.nextAt;
      this.nextAt += this.period;
      this.callback();
    }
    this.time = end;
  }

  /** Сдвиг часов без срабатывания таймеров: вкладка браузера скрыта. */
  jump(ms: number): void {
    this.time += ms;
    this.nextAt += ms;
  }
}

let storage: MemoryStorage;
let fake: FakeTime;

function createStore(): WorkoutRestStore {
  return new WorkoutRestStore({ clock: fake.clock, timers: fake.timers });
}

beforeEach(() => {
  storage = new MemoryStorage();
  fake = new FakeTime();
  vi.stubGlobal('sessionStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WorkoutRestStore: старт, сброс, пропуск', () => {
  it('без отдыха — idle, интервал не запущен', () => {
    const store = createStore();

    expect(isObservableProp(store, 'now')).toBe(true);
    expect(store.phase('session-1')).toBe('idle');
    expect(store.remainingSeconds('session-1')).toBe(0);
    expect(fake.running).toBe(false);
  });

  it('старт запускает отсчёт с полной длительности и сохраняет копию', () => {
    const store = createStore();

    store.start('session-1', 90);

    expect(store.phase('session-1')).toBe('running');
    expect(store.remainingSeconds('session-1')).toBe(90);
    expect(storage.getItem(`${KEY_PREFIX}session-1`)).toBe(JSON.stringify({ endsAt: fake.time + 90_000 }));
    expect(fake.running).toBe(true);
  });

  it('старт после долгого простоя без идущих отдыхов сразу даёт ровно полную длительность', () => {
    const store = createStore();
    fake.advance(3_600_000);

    store.start('session-1', 90);

    expect(store.phase('session-1')).toBe('running');
    expect(store.remainingSeconds('session-1')).toBe(90);
  });

  it('отсчёт идёт по интервалу и округляется вверх', () => {
    const store = createStore();
    store.start('session-1', 90);

    fake.advance(30_000);
    expect(store.remainingSeconds('session-1')).toBe(60);

    fake.advance(WORKOUT_REST_TICK_MS);
    expect(store.remainingSeconds('session-1')).toBe(60);
  });

  it('повторный старт начинает отсчёт заново с новой длительностью', () => {
    const store = createStore();
    store.start('session-1', 90);
    fake.advance(30_000);

    store.start('session-1', 120);

    expect(store.phase('session-1')).toBe('running');
    expect(store.remainingSeconds('session-1')).toBe(120);
    expect(storage.getItem(`${KEY_PREFIX}session-1`)).toBe(JSON.stringify({ endsAt: fake.time + 120_000 }));
  });

  it('пропуск сразу заканчивает отдых и останавливает интервал', () => {
    const store = createStore();
    store.start('session-1', 90);
    fake.advance(10_000);

    store.skip('session-1');

    expect(store.phase('session-1')).toBe('due');
    expect(store.remainingSeconds('session-1')).toBe(0);
    expect(storage.getItem(`${KEY_PREFIX}session-1`)).toBe(JSON.stringify({ endsAt: fake.time }));
    expect(fake.running).toBe(false);
  });

  it('отдых у каждой тренировки свой', () => {
    const store = createStore();
    store.start('session-1', 90);
    store.start('session-2', 30);

    fake.advance(30_000);

    expect(store.phase('session-1')).toBe('running');
    expect(store.remainingSeconds('session-1')).toBe(60);
    expect(store.phase('session-2')).toBe('due');
    expect(store.phase('session-3')).toBe('idle');
  });
});

describe('WorkoutRestStore: окончание и интервал', () => {
  it('переходит в due по интервалу в момент окончания', () => {
    const store = createStore();
    const phases: string[] = [];
    store.start('session-1', 90);
    const dispose = reaction(
      () => store.phase('session-1'),
      phase => {
        phases.push(phase);
      }
    );

    fake.advance(89_750);
    expect(store.phase('session-1')).toBe('running');
    expect(store.remainingSeconds('session-1')).toBe(1);

    fake.advance(WORKOUT_REST_TICK_MS);
    expect(store.phase('session-1')).toBe('due');
    expect(store.remainingSeconds('session-1')).toBe(0);
    expect(phases).toEqual(['due']);
    dispose();
  });

  it('без идущих отдыхов интервал остановлен', () => {
    const store = createStore();
    store.start('session-1', 1);

    fake.advance(1000);

    expect(store.phase('session-1')).toBe('due');
    expect(fake.running).toBe(false);

    const now = store.now;
    fake.advance(60_000);
    expect(store.now).toBe(now);
  });

  it('интервал один на все идущие отдыхи и держится, пока идёт хоть один', () => {
    const store = createStore();
    store.start('session-1', 1);
    store.start('session-2', 10);

    fake.advance(1000);

    expect(store.phase('session-1')).toBe('due');
    expect(fake.running).toBe(true);
    expect(fake.started).toBe(1);

    fake.advance(9000);
    expect(fake.running).toBe(false);
  });

  it('пересчитывает время по возврату вкладки браузера', () => {
    const store = createStore();
    const listeners: (() => void)[] = [];
    const documentTarget = {
      visibilityState: 'hidden' as DocumentVisibilityState,
      addEventListener: (_type: string, listener: () => void) => {
        listeners.push(listener);
      }
    };
    store.listenVisibility(documentTarget as unknown as Pick<Document, 'addEventListener' | 'visibilityState'>);
    store.start('session-1', 90);

    fake.jump(60_000);
    expect(store.remainingSeconds('session-1')).toBe(90);

    for (const listener of listeners) {
      listener();
    }
    expect(store.remainingSeconds('session-1')).toBe(90);

    documentTarget.visibilityState = 'visible';
    for (const listener of listeners) {
      listener();
    }
    expect(store.remainingSeconds('session-1')).toBe(30);
  });
});

describe('WorkoutRestStore: хранилище', () => {
  it('восстанавливает отдых из хранилища при создании', () => {
    storage.setItem(`${KEY_PREFIX}session-1`, JSON.stringify({ endsAt: fake.time + 60_000 }));
    storage.setItem(`${KEY_PREFIX}session-2`, JSON.stringify({ endsAt: fake.time - 1 }));
    storage.setItem('gymmaster:workoutFocus:session-1', JSON.stringify({ position: 0, exerciseId: 'squat' }));

    const store = createStore();

    expect(store.phase('session-1')).toBe('running');
    expect(store.remainingSeconds('session-1')).toBe(60);
    expect(store.phase('session-2')).toBe('due');
    expect(fake.running).toBe(true);
  });

  it('восстановленный истёкший отдых не запускает интервал', () => {
    storage.setItem(`${KEY_PREFIX}session-1`, JSON.stringify({ endsAt: fake.time }));

    const store = createStore();

    expect(store.phase('session-1')).toBe('due');
    expect(fake.running).toBe(false);
  });

  it('отбрасывает битые записи', () => {
    storage.setItem(`${KEY_PREFIX}session-1`, '{');
    storage.setItem(`${KEY_PREFIX}session-2`, JSON.stringify({ endsAt: 'скоро' }));
    storage.setItem(`${KEY_PREFIX}session-3`, JSON.stringify(null));
    storage.setItem(`${KEY_PREFIX}session-4`, JSON.stringify({ endsAt: fake.time + 30_000 }));

    const store = createStore();

    expect(store.phase('session-1')).toBe('idle');
    expect(store.phase('session-2')).toBe('idle');
    expect(store.phase('session-3')).toBe('idle');
    expect(store.remainingSeconds('session-4')).toBe(30);
  });

  it('без хранилища отдых не запускался и старт работает', () => {
    vi.stubGlobal('sessionStorage', {});

    const store = createStore();
    store.start('session-1', 90);

    expect(store.remainingSeconds('session-1')).toBe(90);
  });
});

describe('WorkoutRestStore: retain', () => {
  it('удаляет записи и копии неактивных тренировок и не трогает активные', () => {
    const store = createStore();
    store.start('active', 90);
    store.start('finished', 90);
    store.skip('cancelled');

    store.retain(['active', 'other']);

    expect(store.phase('active')).toBe('running');
    expect(store.phase('finished')).toBe('idle');
    expect(store.phase('cancelled')).toBe('idle');
    expect(storage.getItem(`${KEY_PREFIX}active`)).not.toBeNull();
    expect(storage.getItem(`${KEY_PREFIX}finished`)).toBeNull();
    expect(storage.getItem(`${KEY_PREFIX}cancelled`)).toBeNull();
  });

  it('удаляет восстановленные из хранилища записи неактивных тренировок', () => {
    storage.setItem(`${KEY_PREFIX}gone`, JSON.stringify({ endsAt: fake.time + 30_000 }));
    const store = createStore();

    store.retain([]);

    expect(store.phase('gone')).toBe('idle');
    expect(storage.items.size).toBe(0);
    expect(fake.running).toBe(false);
  });
});
