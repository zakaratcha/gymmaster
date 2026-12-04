import { action, makeObservable, observable } from 'mobx';

import {
  WORKOUT_REST_TICK_MS,
  type WorkoutRest,
  type WorkoutRestPhase
} from '../services/workoutSessions/workoutRest.models';
import { getRestPhase, getRestRemainingSeconds } from '../services/workoutSessions/workoutRest.utils';
import {
  clearWorkoutRest,
  readWorkoutRests,
  saveWorkoutRest
} from '../services/workoutSessions/workoutSessions.service';

const MS_PER_SECOND = 1000;

type Interval = ReturnType<typeof setInterval>;

export type WorkoutRestTimers = {
  setInterval(callback: () => void, ms: number): Interval;
  clearInterval(interval: Interval): void;
};

export type WorkoutRestStoreOptions = {
  /** Текущее время, мс эпохи. */
  clock?(): number;
  readonly timers?: WorkoutRestTimers;
};

type VisibilityDocument = Pick<Document, 'addEventListener' | 'visibilityState'>;

const browserTimers: WorkoutRestTimers = {
  setInterval: (callback, ms) => setInterval(callback, ms),
  clearInterval: interval => {
    clearInterval(interval);
  }
};

/**
 * Отдых тренировок по id: момент окончания, копия в `sessionStorage` и текущее время `now`.
 * `now` обновляется по интервалу, только пока идёт хоть один отдых.
 */
export class WorkoutRestStore {
  @observable now: number;

  private readonly rests = observable.map<string, WorkoutRest>();
  private readonly clock: () => number;
  private readonly timers: WorkoutRestTimers;
  private interval?: Interval;

  constructor({ clock = () => Date.now(), timers = browserTimers }: WorkoutRestStoreOptions = {}) {
    this.clock = clock;
    this.timers = timers;
    this.now = clock();
    makeObservable(this);
    this.restore();
  }

  phase(sessionId: string): WorkoutRestPhase {
    return getRestPhase(this.rests.get(sessionId), this.now);
  }

  remainingSeconds(sessionId: string): number {
    return getRestRemainingSeconds(this.rests.get(sessionId), this.now);
  }

  /** «Старт» и «Сброс»: отсчёт с полной длительности от текущего времени. */
  @action
  start(sessionId: string, seconds: number): void {
    const now = this.clock();
    this.now = now;
    this.put(sessionId, { endsAt: now + seconds * MS_PER_SECOND });
  }

  /** «Пропустить отдых»: отдых заканчивается сейчас. */
  @action
  skip(sessionId: string): void {
    const now = this.clock();
    this.now = now;
    this.put(sessionId, { endsAt: now });
  }

  /** Оставляет отдых только активных тренировок; остальные записи и их копии удаляются. */
  @action
  retain(activeSessionIds: readonly string[]): void {
    const active = new Set(activeSessionIds);
    for (const sessionId of this.rests.keys()) {
      if (!active.has(sessionId)) {
        this.rests.delete(sessionId);
        clearWorkoutRest(sessionId);
      }
    }
    this.syncTicker();
  }

  @action
  tick(): void {
    this.now = this.clock();
    this.syncTicker();
  }

  listenVisibility(documentTarget: VisibilityDocument): void {
    documentTarget.addEventListener('visibilitychange', () => {
      if (documentTarget.visibilityState === 'visible') {
        this.tick();
      }
    });
  }

  @action
  private restore(): void {
    this.now = this.clock();
    for (const [sessionId, rest] of readWorkoutRests()) {
      this.rests.set(sessionId, rest);
    }
    this.syncTicker();
  }

  private put(sessionId: string, rest: WorkoutRest): void {
    this.rests.set(sessionId, rest);
    saveWorkoutRest(sessionId, rest);
    this.syncTicker();
  }

  private syncTicker(): void {
    const running = [...this.rests.values()].some(rest => getRestPhase(rest, this.now) === 'running');
    if (running && this.interval === undefined) {
      this.interval = this.timers.setInterval(() => {
        this.tick();
      }, WORKOUT_REST_TICK_MS);
    } else if (!running && this.interval !== undefined) {
      this.timers.clearInterval(this.interval);
      this.interval = undefined;
    }
  }
}

export const workoutRests = new WorkoutRestStore();

if (typeof document !== 'undefined') {
  workoutRests.listenVisibility(document);
}
