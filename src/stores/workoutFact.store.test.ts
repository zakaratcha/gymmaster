import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, type RequestConfig } from '../services/api/api.models.ts';
import { defaultMeasures, type Measure } from '../services/exercises/exerciseMeasures.models.ts';
import {
  reps,
  time,
  weight,
  weightRepsDraft,
  weightRepsInput,
  weightRepsValues
} from '../services/setValues/setValues.fixtures.ts';
import type { DraftValues, SetValue, SetValueInput } from '../services/setValues/setValues.models.ts';
import type { DraftExercise, DraftSet } from '../services/workoutSessions/workoutFact.models.ts';
import type {
  UpdateWorkoutSessionRequest,
  WorkoutSession,
  WorkoutSessionSet
} from '../services/workoutSessions/workoutSessions.models.ts';
import { type SaveWorkoutFact, WorkoutFactStore, WorkoutFactStores } from './workoutFact.store.ts';

type SaveCall = {
  readonly payload: UpdateWorkoutSessionRequest;
  readonly config: RequestConfig | undefined;
  resolve(session: WorkoutSession): void;
  reject(error: unknown): void;
};

const BACKUP_KEY = 'gymmaster:workoutFact:session-1';

class MemoryStorage {
  readonly items = new Map<string, string>();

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

function serverSet(id: string, reps: number, weightKg: number): WorkoutSessionSet {
  const values = weightRepsValues(reps, weightKg);
  return { id, values, status: 'pending', target: { values } };
}

const initialSession: WorkoutSession = {
  id: 'session-1',
  clientId: 'client-1',
  splitTag: 'ноги',
  status: 'in_progress',
  startedAt: '2026-01-01T10:00:00.000Z',
  plan: null,
  exercises: [
    {
      exerciseId: 'squat',
      exerciseName: 'Присед',
      measures: defaultMeasures,
      sets: [serverSet('s1', 8, 80.5), serverSet('s2', 10, 82.5)]
    }
  ]
};

let storage: MemoryStorage;
let calls: SaveCall[];
let save: SaveWorkoutFact;
let issuedIds: number;

function targetOf(setId: string | undefined): WorkoutSessionSet['target'] {
  return initialSession.exercises[0]?.sets.find(({ id }) => id === setId)?.target ?? null;
}

function toSetValues(inputs: readonly SetValueInput[], measures: readonly Measure[]): SetValue[] {
  return measures.map(measure => ({
    measure,
    value: inputs.find(({ measureId }) => measureId === measure.id)?.value ?? null
  }));
}

// Ответ сервера на тело: подходы без id получают новые id, порядок тела сохраняется.
function responseFor(
  payload: UpdateWorkoutSessionRequest,
  measures: readonly Measure[] = defaultMeasures
): WorkoutSession {
  return {
    ...initialSession,
    exercises: payload.exercises.map(exercise => ({
      exerciseId: exercise.exerciseId,
      exerciseName: exercise.exerciseId,
      measures,
      sets: exercise.sets.map(set => {
        issuedIds += 1;
        return {
          id: set.id ?? `issued-${issuedIds}`,
          values: toSetValues(set.values, measures),
          status: set.status ?? 'done',
          target: targetOf(set.id)
        };
      })
    }))
  };
}

function lastCall(): SaveCall {
  const call = calls.at(-1);
  if (call === undefined) {
    throw new Error('Сохранений не было');
  }

  return call;
}

async function settle(): Promise<void> {
  for (let tick = 0; tick < 10; tick += 1) {
    await Promise.resolve();
  }
}

async function respond(call: SaveCall = lastCall()): Promise<void> {
  call.resolve(responseFor(call.payload));
  await settle();
}

async function respondWith(measures: readonly Measure[]): Promise<void> {
  const call = lastCall();
  call.resolve(responseFor(call.payload, measures));
  await settle();
}

async function fail(error: unknown, call: SaveCall = lastCall()): Promise<void> {
  call.reject(error);
  await settle();
}

function createStore(drafts?: DraftExercise[], onCancelled?: () => void): WorkoutFactStore {
  return new WorkoutFactStore({
    clientId: 'client-1',
    sessionId: 'session-1',
    session: initialSession,
    drafts,
    save,
    onCancelled
  });
}

function withSet(store: WorkoutFactStore, setPosition: number, change: (set: DraftSet) => DraftSet): DraftExercise[] {
  return store.drafts.map((draft, index) =>
    index === 0
      ? { ...draft, sets: draft.sets.map((set, position) => (position === setPosition ? change(set) : set)) }
      : draft
  );
}

function withSetValues(store: WorkoutFactStore, setPosition: number, values: DraftValues): DraftExercise[] {
  return withSet(store, setPosition, set => ({ ...set, values: { ...set.values, ...values } }));
}

function withStatus(store: WorkoutFactStore, setPosition: number, status: DraftSet['status']): DraftExercise[] {
  return withSet(store, setPosition, set => ({ ...set, status }));
}

function withNewSet(store: WorkoutFactStore, set: DraftSet): DraftExercise[] {
  return store.drafts.map((draft, index) => (index === 0 ? { ...draft, sets: [...draft.sets, set] } : draft));
}

function newSet(key: string, reps: string, weightKg: string): DraftSet {
  return { key, values: weightRepsDraft(reps, weightKg), status: 'done', target: null };
}

function sentSets(call: SaveCall = lastCall()): UpdateWorkoutSessionRequest['exercises'][number]['sets'] {
  return call.payload.exercises[0]?.sets ?? [];
}

function sentReps(): number | null | undefined {
  return sentSets()[0]?.values.find(({ measureId }) => measureId === 'reps')?.value;
}

function backupDrafts(): unknown {
  const raw = storage.getItem(BACKUP_KEY);
  return raw === null ? null : (JSON.parse(raw) as { drafts: unknown }).drafts;
}

beforeEach(() => {
  vi.useFakeTimers();
  storage = new MemoryStorage();
  vi.stubGlobal('sessionStorage', storage);
  calls = [];
  issuedIds = 0;
  save = vi.fn(
    (_clientId: string, _sessionId: string, payload: UpdateWorkoutSessionRequest, config?: RequestConfig) =>
      new Promise<WorkoutSession>((resolve, reject) => {
        calls.push({ payload, config, resolve, reject });
      })
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('WorkoutFactStore: отправка', () => {
  it('открытая тренировка сохранена, запросов нет', () => {
    const store = createStore();

    expect(store.status).toEqual({ kind: 'saved', text: 'Сохранено' });
    expect(calls).toHaveLength(0);
  });

  it('ввод сохраняется через 1 с без изменений', () => {
    const store = createStore();

    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'typing');
    expect(store.status.text).toBe('Сохраняется…');
    vi.advanceTimersByTime(999);
    expect(calls).toHaveLength(0);

    vi.advanceTimersByTime(1);
    expect(calls).toHaveLength(1);
    expect(sentSets()[0]).toEqual({ id: 's1', values: weightRepsInput(12, 80.5), status: 'pending' });
  });

  it('новый ввод откладывает сохранение ещё на 1 с', () => {
    const store = createStore();

    store.setDrafts(withSetValues(store, 0, { reps: '1' }), 'typing');
    vi.advanceTimersByTime(800);
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'typing');
    vi.advanceTimersByTime(800);
    expect(calls).toHaveLength(0);

    vi.advanceTimersByTime(200);
    expect(calls).toHaveLength(1);
    expect(sentReps()).toBe(12);
  });

  it('flush отправляет ввод сразу и снимает отложенную отправку', () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'typing');

    store.flush();
    expect(calls).toHaveLength(1);

    vi.advanceTimersByTime(5000);
    expect(calls).toHaveLength(1);
  });

  it('остальные изменения отправляются сразу', () => {
    const store = createStore();

    store.setDrafts(withStatus(store, 0, 'done'), 'immediate');

    expect(calls).toHaveLength(1);
    expect(sentSets()[0]?.status).toBe('done');
  });

  it('после ответа — «Сохранено»', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');

    await respond();

    expect(store.status.text).toBe('Сохранено');
    expect(store.sending).toBe(false);
  });

  it('тело без разницы с подтверждённым не отправляется', () => {
    const store = createStore();

    store.setDrafts(withSetValues(store, 0, { reps: '8.0' }), 'immediate');
    store.setDrafts(withNewSet(store, newSet('n1', '', '')), 'immediate');
    store.setDrafts(withSetValues(store, 1, { reps: '' }), 'immediate');
    vi.advanceTimersByTime(5000);

    expect(calls).toHaveLength(0);
    expect(store.status.text).toBe('Не сохранено: «Присед», подход 2: Повторы — целое число больше 0');
  });

  it('изменения во время запроса уходят одним сохранением после ответа', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');

    store.setDrafts(withSetValues(store, 0, { weight: '90' }), 'immediate');
    store.setDrafts(withStatus(store, 1, 'skipped'), 'immediate');
    store.setDrafts(withSetValues(store, 1, { reps: '11' }), 'typing');
    vi.advanceTimersByTime(1000);
    expect(calls).toHaveLength(1);

    await respond(calls[0]);

    expect(calls).toHaveLength(2);
    expect(sentSets()).toEqual([
      { id: 's1', values: weightRepsInput(12, 90), status: 'pending' },
      { id: 's2', values: weightRepsInput(11, 82.5), status: 'skipped' }
    ]);
    await respond();
    expect(calls).toHaveLength(2);
    expect(store.status.text).toBe('Сохранено');
  });

  it('ответ не меняет введённое во время запроса и выдаёт id новому подходу', async () => {
    const store = createStore();
    store.setDrafts(withNewSet(store, newSet('n1', '6', '70')), 'immediate');
    store.setDrafts(withSetValues(store, 2, { reps: '7' }), 'typing');

    await respond(calls[0]);

    expect(store.drafts[0]?.sets[2]).toEqual({ ...newSet('n1', '7', '70'), id: 'issued-3' });
    vi.advanceTimersByTime(1000);
    expect(calls).toHaveLength(2);
    expect(sentSets()[2]).toEqual({ id: 'issued-3', values: weightRepsInput(7, 70), status: 'done' });
  });
});

describe('WorkoutFactStore: сбой и повторы', () => {
  it('сбой связи: повторы через 2, 4, 8 с, ввод остаётся', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');

    await fail(new TypeError('Failed to fetch'));
    expect(store.status).toEqual({
      kind: 'unsaved',
      text: 'Не сохранено: нет связи с сервером. Повторим автоматически',
      action: { kind: 'retry', label: 'Повторить' }
    });
    expect(store.drafts[0]?.sets[0]?.values.reps).toBe('12');

    vi.advanceTimersByTime(1999);
    expect(calls).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(calls).toHaveLength(2);

    await fail(new ApiError(503, undefined));
    vi.advanceTimersByTime(3999);
    expect(calls).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(calls).toHaveLength(3);

    await fail(new ApiError(500, undefined));
    vi.advanceTimersByTime(8000);
    expect(calls).toHaveLength(4);

    await respond();
    expect(store.status.text).toBe('Сохранено');
  });

  it('«Повторить» отправляет сразу и сбрасывает интервал', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    await fail(new TypeError('Failed to fetch'));
    vi.advanceTimersByTime(2000);
    await fail(new TypeError('Failed to fetch'));

    store.retry();
    expect(calls).toHaveLength(3);
    await fail(new TypeError('Failed to fetch'));

    vi.advanceTimersByTime(2000);
    expect(calls).toHaveLength(4);
  });

  it('интервал не превышает 30 с', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    await fail(new TypeError('Failed to fetch'));
    for (const delay of [2000, 4000, 8000, 16_000, 30_000]) {
      vi.advanceTimersByTime(delay);
      await fail(new TypeError('Failed to fetch'));
    }

    vi.advanceTimersByTime(29_999);
    expect(calls).toHaveLength(6);
    vi.advanceTimersByTime(1);
    expect(calls).toHaveLength(7);
  });

  it('отказ 400 — без автоповтора, новое изменение — одна попытка', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');

    await fail(new ApiError(400, { error: 'Некорректный подход' }));
    expect(store.status).toEqual({
      kind: 'unsaved',
      text: 'Не сохранено: Некорректный подход. Перезагрузите тренировку, чтобы получить актуальные подходы',
      action: { kind: 'reload', label: 'Перезагрузить тренировку' }
    });
    vi.advanceTimersByTime(60_000);
    expect(calls).toHaveLength(1);

    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'immediate');
    expect(calls).toHaveLength(2);
    await fail(new ApiError(400, { error: 'Некорректный подход' }));
    vi.advanceTimersByTime(60_000);
    expect(calls).toHaveLength(2);
  });

  it('409 — «тренировка уже завершена» без автоповтора', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');

    await fail(new ApiError(409, { error: 'workout_session_completed' }));
    vi.advanceTimersByTime(60_000);

    expect(calls).toHaveLength(1);
    expect(store.status.text).toBe('Не сохранено: тренировка уже завершена');
  });

  it('успешное сохранение после отказа снимает отказ', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    await fail(new ApiError(400, { error: 'Некорректный подход' }));

    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'immediate');
    await respond();

    expect(store.status.text).toBe('Сохранено');
  });

  it('403 — нужно войти снова, без повторов, копия остаётся', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');

    await fail(new ApiError(403, { error: 'forbidden' }));
    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'immediate');
    vi.advanceTimersByTime(60_000);
    store.sendOnHide();

    expect(calls).toHaveLength(1);
    expect(store.status.text).toBe('Не сохранено: нужно войти снова');
    expect(store.status.action?.label).toBe('Войти снова');
    expect(backupDrafts()).toEqual(store.drafts);
  });

  it('404 — тренировка отменена: стор остановлен, копия удалена, стор вне реестра', async () => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', initialSession);
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'typing');
    store.flush();
    expect(storage.items.has(BACKUP_KEY)).toBe(true);

    await fail(new ApiError(404, { error: 'not_found' }));

    expect(store.status).toEqual({
      kind: 'unsaved',
      text: 'Не сохранено: тренировка отменена',
      action: { kind: 'close', label: 'Закрыть вкладку' }
    });
    expect(storage.items.has(BACKUP_KEY)).toBe(false);
    expect(stores.get('session-1')).toBeUndefined();

    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'immediate');
    vi.advanceTimersByTime(60_000);
    expect(calls).toHaveLength(1);
    expect(storage.items.has(BACKUP_KEY)).toBe(false);
  });
});

describe('WorkoutFactStore: остановка, завершение, удаление', () => {
  it('stop ждёт идущий запрос и снимает отложенную отправку', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    store.setDrafts(withSetValues(store, 0, { weight: '90' }), 'typing');

    let stopped = false;
    void store.stop().then(() => {
      stopped = true;
    });
    await settle();
    expect(stopped).toBe(false);

    await respond();
    expect(stopped).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(calls).toHaveLength(1);
  });

  it('после stop ошибка идущего запроса не показывается и не повторяется', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    const stopping = store.stop();

    await fail(new TypeError('Failed to fetch'));
    await stopping;
    vi.advanceTimersByTime(60_000);

    expect(store.error).toBeUndefined();
    expect(calls).toHaveLength(1);
  });

  it('после stop изменения не отправляются, resume отправляет их', async () => {
    const store = createStore();
    await store.stop();

    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    store.sendOnHide();
    expect(calls).toHaveLength(0);

    store.resume();
    expect(calls).toHaveLength(1);
  });

  it('saveNow ждёт идущий запрос и отправляет переданное тело', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    const stopping = store.stop();
    const body = {
      payload: {
        exercises: [{ exerciseId: 'squat', sets: [{ values: weightRepsInput(5, 50), status: 'done' as const }] }]
      },
      newSetKeys: []
    };

    const saving = store.saveNow(body);
    await settle();
    expect(calls).toHaveLength(1);

    await respond(calls[0]);
    await stopping;
    expect(calls).toHaveLength(2);
    expect(lastCall().payload).toEqual(body.payload);
    await respond();
    await saving;
    vi.advanceTimersByTime(60_000);
    expect(calls).toHaveLength(2);
  });

  it('saveNow возвращает ошибку вызывающему, не меняя состояние', async () => {
    const store = createStore();
    await store.stop();

    const saving = store.saveNow({ payload: { exercises: [] }, newSetKeys: [] });
    await settle();
    await fail(new ApiError(400, { error: 'Некорректный подход' }));

    await expect(saving).rejects.toBeInstanceOf(ApiError);
    expect(store.error).toBeUndefined();
  });

  it('dispose снимает таймеры и повторы, игнорирует ответ и удаляет копию', async () => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', initialSession);
    store.setDrafts(withNewSet(store, newSet('n1', '6', '70')), 'immediate');
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'typing');

    stores.dispose('session-1');
    await respond(calls[0]);
    vi.advanceTimersByTime(60_000);

    expect(calls).toHaveLength(1);
    expect(store.drafts[0]?.sets[2]?.id).toBeUndefined();
    expect(storage.items.has(BACKUP_KEY)).toBe(false);
    expect(stores.get('session-1')).toBeUndefined();
  });

  it('dispose после сбоя связи останавливает автоповтор', async () => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', initialSession);
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    await fail(new TypeError('Failed to fetch'));

    stores.dispose('session-1');
    vi.advanceTimersByTime(60_000);

    expect(calls).toHaveLength(1);
  });

  it('dispose без стора удаляет копию', () => {
    storage.setItem(BACKUP_KEY, JSON.stringify({ drafts: [] }));

    new WorkoutFactStores(save).dispose('session-1');

    expect(storage.items.has(BACKUP_KEY)).toBe(false);
  });

  it('disposeAll останавливает все сторы, копии остаются', async () => {
    const stores = new WorkoutFactStores(save);
    const first = stores.create('client-1', 'session-1', initialSession);
    const second = stores.create('client-2', 'session-2', { ...initialSession, id: 'session-2' });
    first.setDrafts(withSetValues(first, 0, { reps: '12' }), 'immediate');
    second.setDrafts(withSetValues(second, 0, { reps: '7' }), 'typing');

    stores.disposeAll();
    await fail(new TypeError('Failed to fetch'), calls[0]);
    vi.advanceTimersByTime(60_000);

    expect(calls).toHaveLength(1);
    expect(first.error).toBeUndefined();
    expect(stores.get('session-1')).toBeUndefined();
    expect(stores.get('session-2')).toBeUndefined();
    expect(storage.items.has(BACKUP_KEY)).toBe(true);
    expect(storage.items.has('gymmaster:workoutFact:session-2')).toBe(true);
  });

  it('create заменяет стор той же тренировки, прежний больше не сохраняет', () => {
    const stores = new WorkoutFactStores(save);
    const previous = stores.create('client-1', 'session-1', initialSession);
    const next = stores.create('client-1', 'session-1', initialSession);

    previous.setDrafts(withSetValues(previous, 0, { reps: '12' }), 'immediate');

    expect(stores.get('session-1')).toBe(next);
    expect(calls).toHaveLength(0);
  });
});

describe('WorkoutFactStore: скрытие страницы', () => {
  it('без запроса в полёте неподтверждённое уходит сразу с keepalive', () => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', initialSession);
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'typing');

    stores.sendPendingOnHide();

    expect(calls).toHaveLength(1);
    expect(lastCall().config).toEqual({ keepalive: true });
    vi.advanceTimersByTime(1000);
    expect(calls).toHaveLength(1);
  });

  it('с запросом в полёте второй запрос не уходит', () => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', initialSession);
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'typing');

    stores.sendPendingOnHide();

    expect(calls).toHaveLength(1);
    expect(lastCall().config).toBeUndefined();
  });

  it('без изменений запрос не уходит', () => {
    const stores = new WorkoutFactStores(save);
    stores.create('client-1', 'session-1', initialSession);

    stores.sendPendingOnHide();

    expect(calls).toHaveLength(0);
  });

  it('pagehide и скрытие документа отправляют неподтверждённое, показ — нет', () => {
    const stores = new WorkoutFactStores(save);
    const windowTarget = new EventTarget();
    const visibility: { visibilityState: DocumentVisibilityState } = { visibilityState: 'visible' };
    const documentTarget = Object.assign(new EventTarget(), visibility);
    stores.listenPageHide(windowTarget, documentTarget);
    const store = stores.create('client-1', 'session-1', initialSession);

    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'typing');
    documentTarget.dispatchEvent(new Event('visibilitychange'));
    expect(calls).toHaveLength(0);

    documentTarget.visibilityState = 'hidden';
    documentTarget.dispatchEvent(new Event('visibilitychange'));
    expect(calls).toHaveLength(1);

    calls[0]?.resolve(responseFor(calls[0].payload));
    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'typing');
    windowTarget.dispatchEvent(new Event('pagehide'));
    expect(calls).toHaveLength(1);
  });

  it('pagehide после ответа отправляет новое изменение', async () => {
    const stores = new WorkoutFactStores(save);
    const windowTarget = new EventTarget();
    stores.listenPageHide(windowTarget, Object.assign(new EventTarget(), { visibilityState: 'visible' as const }));
    const store = stores.create('client-1', 'session-1', initialSession);
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    await respond();

    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'typing');
    windowTarget.dispatchEvent(new Event('pagehide'));

    expect(calls).toHaveLength(2);
    expect(lastCall().config).toEqual({ keepalive: true });
  });
});

async function createRejectedStore(status: number, error: string): Promise<WorkoutFactStore> {
  const store = createStore();
  store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
  await fail(new ApiError(status, { error }));
  return store;
}

describe('WorkoutFactStore: отклонённое тело', () => {
  // Все пути входа в отправку: уход из поля и Enter, таймер ввода, возобновление, скрытие страницы.
  const paths: readonly (readonly [string, (store: WorkoutFactStore) => Promise<void> | void])[] = [
    [
      'flush',
      store => {
        store.flush();
      }
    ],
    [
      'таймер ввода',
      store => {
        store.setDrafts(store.drafts, 'typing');
        vi.advanceTimersByTime(1000);
      }
    ],
    [
      'resume',
      async store => {
        await store.stop();
        store.resume();
      }
    ],
    [
      'sendOnHide',
      store => {
        store.sendOnHide();
      }
    ]
  ];
  const rejections: readonly (readonly [number, string])[] = [
    [400, 'Некорректный подход'],
    [409, 'workout_session_completed']
  ];

  describe.each(rejections)('отказ %i', (status, error) => {
    it.each(paths)('то же тело не уходит повторно: %s', async (_name, send) => {
      const store = await createRejectedStore(status, error);
      const rejected = store.status;

      await send(store);
      await send(store);
      vi.advanceTimersByTime(60_000);

      expect(calls).toHaveLength(1);
      expect(store.status).toEqual(rejected);
      expect(backupDrafts()).toEqual(store.drafts);
    });

    it('изменение после отказа уходит один раз', async () => {
      const store = await createRejectedStore(status, error);

      store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'typing');
      vi.advanceTimersByTime(1000);
      store.flush();
      store.sendOnHide();

      expect(calls).toHaveLength(2);
      expect(sentReps()).toBe(13);
    });

    it('изменение после отказа при скрытии уходит с keepalive', async () => {
      const store = await createRejectedStore(status, error);

      store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'typing');
      store.sendOnHide();
      vi.advanceTimersByTime(60_000);

      expect(calls).toHaveLength(2);
      expect(lastCall().config).toEqual({ keepalive: true });
      expect(sentReps()).toBe(13);
    });
  });

  it('отклонённое тело, набранное заново во время запроса, не уходит после ответа с отказом', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'immediate');
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');

    await fail(new ApiError(400, { error: 'Некорректный подход' }));

    expect(calls).toHaveLength(1);
  });

  it('после сбоя связи то же тело уходит по уходу из поля, скрытию и автоповтором', async () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    await fail(new TypeError('Failed to fetch'));

    store.flush();
    expect(calls).toHaveLength(2);
    await fail(new TypeError('Failed to fetch'));

    store.sendOnHide();
    expect(calls).toHaveLength(3);
    await fail(new TypeError('Failed to fetch'));

    vi.advanceTimersByTime(60_000);
    expect(calls).toHaveLength(4);
    expect(sentReps()).toBe(12);
  });

  it('сбой связи после отказа: возврат к отклонённому значению снова отправляется', async () => {
    const store = await createRejectedStore(400, 'Некорректный подход');
    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'immediate');
    await fail(new TypeError('Failed to fetch'));

    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');

    expect(calls).toHaveLength(3);
  });

  it('успешное сохранение после отказа снимает запрет', async () => {
    const store = await createRejectedStore(400, 'Некорректный подход');
    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'immediate');
    await respond();

    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');

    expect(calls).toHaveLength(3);
    expect(sentReps()).toBe(12);
  });

  it('saveNow отправляет отклонённое тело и возвращает отказ', async () => {
    const store = await createRejectedStore(400, 'Некорректный подход');
    await store.stop();

    const saving = store.saveNow(store.autosave);
    await settle();
    expect(calls).toHaveLength(2);
    await fail(new ApiError(400, { error: 'Некорректный подход' }));

    await expect(saving).rejects.toBeInstanceOf(ApiError);
  });
});

const NO_CATALOG: ReadonlyMap<string, readonly Measure[]> = new Map();

// Свежая тренировка сервера: у «Приседа» другие меры, значения подхода 1 — переданные.
function sessionWithMeasures(...values: readonly SetValue[]): WorkoutSession {
  return {
    ...initialSession,
    exercises: initialSession.exercises.map(exercise => ({
      ...exercise,
      measures: values.map(({ measure }) => measure),
      sets: exercise.sets.slice(0, 1).map(set => ({ ...set, values, target: { values } }))
    }))
  };
}

function createSingleSetStore(): WorkoutFactStore {
  const session = sessionWithMeasures(...weightRepsValues(8, 80.5));
  return new WorkoutFactStore({ clientId: 'client-1', sessionId: 'session-1', session, save });
}

describe('WorkoutFactStore: settled', () => {
  it('true, пока всё подтверждено, и снова true после ответа', async () => {
    const store = createStore();
    expect(store.settled).toBe(true);

    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    expect(store.settled).toBe(false);
    await respond();

    expect(store.settled).toBe(true);
  });

  it('false при идущем сохранении, даже если черновик вернули к подтверждённому', () => {
    const store = createStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    store.setDrafts(withSetValues(store, 0, { reps: '8' }), 'typing');

    expect(store.settled).toBe(false);
  });

  it('false при ошибке, некорректном и незаполненном новом подходе', async () => {
    const rejected = await createRejectedStore(400, 'Некорректный подход');
    rejected.setDrafts(withSetValues(rejected, 0, { reps: '8' }), 'typing');
    expect(rejected.pending).toBe(false);
    expect(rejected.settled).toBe(false);

    const invalid = createStore();
    invalid.setDrafts(withSetValues(invalid, 0, { reps: '' }), 'immediate');
    expect(invalid.pending).toBe(false);
    expect(invalid.settled).toBe(false);

    const blank = createStore();
    blank.setDrafts(withNewSet(blank, newSet('n1', '', '')), 'immediate');
    expect(blank.status.text).toBe('Сохранено');
    expect(blank.settled).toBe(false);
  });
});

describe('WorkoutFactStore: смена мер', () => {
  it('несохранённое в оставшейся мере остаётся и уходит, убранная мера пропадает', async () => {
    const store = createSingleSetStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12', weight: '90' }), 'immediate');
    await fail(new TypeError('Failed to fetch'));

    store.alignMeasures(sessionWithMeasures({ measure: reps, value: 8 }, { measure: time, value: null }), NO_CATALOG);
    expect(store.drafts[0]?.sets[0]?.values).toEqual({ reps: '12', time: '' });
    store.flush();

    expect(calls).toHaveLength(2);
    expect(sentSets()[0]?.values).toEqual([
      { measureId: 'reps', value: 12 },
      { measureId: 'time', value: null }
    ]);
    await respondWith([reps, time]);
    expect(store.status.text).toBe('Сохранено');
  });

  it('свежая тренировка, прочитанная до ответа на сохранение, не возвращает старые значения', async () => {
    const store = createSingleSetStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    await respond();

    store.alignMeasures(sessionWithMeasures({ measure: reps, value: 8 }), NO_CATALOG);
    store.flush();

    expect(store.drafts[0]?.sets[0]?.values).toEqual({ reps: '12' });
    expect(store.status.text).toBe('Сохранено');
    expect(calls).toHaveLength(1);
  });

  it('отказ после правки убранной меры снимается без запроса, копия удаляется', async () => {
    const store = createSingleSetStore();
    store.setDrafts(withSetValues(store, 0, { weight: '90' }), 'immediate');
    await fail(new ApiError(400, { error: 'У упражнения «Присед» нет меры «Вес»' }));
    expect(storage.items.has(BACKUP_KEY)).toBe(true);

    store.alignMeasures(sessionWithMeasures({ measure: reps, value: 8 }), NO_CATALOG);
    store.flush();

    expect(calls).toHaveLength(1);
    expect(store.status.text).toBe('Сохранено');
    expect(store.settled).toBe(true);
    expect(storage.items.has(BACKUP_KEY)).toBe(false);
  });

  it('отказ после правки убранной и оставшейся мер: приведённый факт уходит', async () => {
    const store = createSingleSetStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12', weight: '90' }), 'immediate');
    await fail(new ApiError(400, { error: 'У упражнения «Присед» нет меры «Вес»' }));

    store.alignMeasures(sessionWithMeasures({ measure: reps, value: 8 }), NO_CATALOG);
    store.flush();

    expect(calls).toHaveLength(2);
    expect(sentSets()[0]?.values).toEqual([{ measureId: 'reps', value: 12 }]);
  });

  it('меры не менялись — отказ остаётся, то же тело не уходит', async () => {
    const store = createSingleSetStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    await fail(new ApiError(400, { error: 'Некорректный подход' }));
    const rejected = store.status;

    store.alignMeasures(sessionWithMeasures(...weightRepsValues(8, 80.5)), NO_CATALOG);
    store.flush();

    expect(calls).toHaveLength(1);
    expect(store.status).toEqual(rejected);
  });

  it.each([
    [401, 'Не сохранено: нужно войти снова'],
    [409, 'Не сохранено: тренировка уже завершена'],
    [422, 'Не сохранено: Не удалось сохранить факт тренировки']
  ])('приведение не снимает ошибку %i', async (status, text) => {
    const store = createSingleSetStore();
    store.setDrafts(withSetValues(store, 0, { weight: '90' }), 'immediate');
    await fail(new ApiError(status, undefined));

    store.alignMeasures(sessionWithMeasures({ measure: reps, value: 8 }), NO_CATALOG);

    expect(store.status.text).toBe(text);
  });

  it('упражнение, которого нет на сервере, получает меры справочника', () => {
    const store = createSingleSetStore();
    const added = { exerciseId: 'hang', exerciseName: 'Вис', measures: defaultMeasures, sets: [newSet('n1', '6', '')] };
    store.setDrafts([...store.drafts, added], 'typing');

    store.alignMeasures(sessionWithMeasures(...weightRepsValues(8, 80.5)), new Map([['hang', [reps]]]));

    expect(store.drafts[1]).toMatchObject({ measures: [reps], sets: [{ values: { reps: '6' } }] });
  });

  it('ответ с добавленной мерой: «Сохранено», у подхода новое пустое поле, введённое за время запроса остаётся', async () => {
    const store = createSingleSetStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    store.setDrafts(withSetValues(store, 0, { reps: '13' }), 'typing');

    await respondWith([weight, reps, time]);
    expect(store.drafts[0]?.measures).toEqual([weight, reps, time]);
    expect(store.drafts[0]?.sets[0]?.values).toEqual({ weight: '80.5', reps: '13', time: '' });

    vi.advanceTimersByTime(1000);
    await respondWith([weight, reps, time]);
    expect(calls).toHaveLength(2);
    expect(store.status.text).toBe('Сохранено');
  });

  it('ответ без убранной меры: поля нет, «Сохранено», копия удалена', async () => {
    const store = createSingleSetStore();
    store.setDrafts(withStatus(store, 0, 'skipped'), 'immediate');
    expect(storage.items.has(BACKUP_KEY)).toBe(true);

    await respondWith([reps]);

    expect(store.drafts[0]?.sets[0]?.values).toEqual({ reps: '8' });
    expect(store.status.text).toBe('Сохранено');
    expect(storage.items.has(BACKUP_KEY)).toBe(false);
  });

  it('ответ с переставленными мерами: «Сохранено» без второго запроса', async () => {
    const store = createSingleSetStore();
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');

    await respondWith([reps, weight]);

    expect(store.status.text).toBe('Сохранено');
    expect(calls).toHaveLength(1);
  });
});

// Тренировка с «Планка» из одного подхода: время на сервере — переданное.
function plankSession(seconds: number): WorkoutSession {
  return sessionWithMeasures({ measure: time, value: seconds });
}

function createPlankStore(): WorkoutFactStore {
  return new WorkoutFactStore({ clientId: 'client-1', sessionId: 'session-1', session: plankSession(60), save });
}

describe('WorkoutFactStore: время', () => {
  it('ввод уходит секундами, смена записи «90» на «1:30» запроса не вызывает', async () => {
    const store = createPlankStore();
    expect(store.drafts[0]?.sets[0]?.values).toEqual({ time: '1:00' });

    store.setDrafts(withSetValues(store, 0, { time: '90' }), 'typing');
    vi.advanceTimersByTime(1000);
    expect(sentSets()[0]?.values).toEqual([{ measureId: 'time', value: 90 }]);
    await respondWith([time]);
    expect(store.status.text).toBe('Сохранено');

    store.setDrafts(withSetValues(store, 0, { time: '1:30' }), 'typing');
    store.flush();
    vi.advanceTimersByTime(5000);

    expect(calls).toHaveLength(1);
    expect(store.status.text).toBe('Сохранено');
  });

  it('уход из поля сразу после ввода: один запрос', () => {
    const store = createPlankStore();

    store.setDrafts(withSetValues(store, 0, { time: '90' }), 'typing');
    store.setDrafts(withSetValues(store, 0, { time: '1:30' }), 'typing');
    store.flush();
    vi.advanceTimersByTime(5000);

    expect(calls).toHaveLength(1);
  });

  it('ответ на сохранение не меняет введённый текст', async () => {
    const store = createPlankStore();
    store.setDrafts(withSetValues(store, 0, { time: '90' }), 'typing');
    vi.advanceTimersByTime(1000);

    await respondWith([time]);

    expect(store.drafts[0]?.sets[0]?.values).toEqual({ time: '90' });
  });

  it('неверная запись не уходит и остаётся в копии', () => {
    const store = createPlankStore();

    store.setDrafts(withSetValues(store, 0, { time: '1:5' }), 'typing');
    vi.advanceTimersByTime(1000);

    expect(calls).toHaveLength(0);
    expect(store.status.text).toBe('Не сохранено: «Присед», подход 1: Время — мм:сс, секунды от 00 до 59');
    expect(backupDrafts()).toEqual(store.drafts);
    expect(store.drafts[0]?.sets[0]?.values).toEqual({ time: '1:5' });
  });
});

describe('WorkoutFactStore: копия в sessionStorage', () => {
  it('неподтверждённое пишется в копию без незаполненных подходов и снимается на «Сохранено»', async () => {
    const store = createStore();
    store.setDrafts(withNewSet(store, newSet('blank', '', '')), 'immediate');
    expect(storage.items.has(BACKUP_KEY)).toBe(false);

    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'typing');
    expect(backupDrafts()).toEqual([
      { ...store.drafts[0], sets: store.drafts[0]?.sets.filter(set => set.key !== 'blank') }
    ]);

    vi.advanceTimersByTime(1000);
    expect(storage.items.has(BACKUP_KEY)).toBe(true);
    await respond();
    expect(store.status.text).toBe('Сохранено');
    expect(storage.items.has(BACKUP_KEY)).toBe(false);
  });

  it('некорректное значение остаётся в копии', async () => {
    const store = createStore();

    store.setDrafts(withSetValues(store, 0, { reps: '' }), 'immediate');
    await settle();

    expect(calls).toHaveLength(0);
    expect(backupDrafts()).toEqual(store.drafts);
  });

  it('стор из копии восстанавливает её поверх данных сервера и сохраняет', () => {
    const drafts: DraftExercise[] = [
      {
        exerciseId: 'squat',
        exerciseName: 'Присед',
        measures: defaultMeasures,
        sets: [{ key: 's1', id: 's1', values: weightRepsDraft('12', '80.5'), status: 'pending', target: null }]
      }
    ];
    const store = createStore(drafts);

    store.flush();

    expect(store.drafts).toBe(drafts);
    expect(calls).toHaveLength(1);
    expect(sentSets()).toEqual([{ id: 's1', values: weightRepsInput(12, 80.5), status: 'pending' }]);
    expect(backupDrafts()).toEqual(drafts);
  });

  it('недоступное хранилище не мешает сохранению', async () => {
    vi.stubGlobal('sessionStorage', {});
    const store = createStore();

    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    await respond();

    expect(store.status.text).toBe('Сохранено');
  });
});

function storeBackup(values: DraftValues, measures: readonly Measure[] = defaultMeasures): void {
  const sets = [{ key: 's1', id: 's1', values, status: 'pending', target: null }];
  const draft = { exerciseId: 'squat', exerciseName: 'Присед', measures, sets };
  storage.setItem(BACKUP_KEY, JSON.stringify({ drafts: [draft] }));
}

describe('WorkoutFactStores: open', () => {
  const squatReps: SetValue = { measure: reps, value: 8 };
  const loaded = sessionWithMeasures(...weightRepsValues(8, 80.5));

  it('завершённая тренировка: стора нет, прежний и копия удалены', () => {
    const stores = new WorkoutFactStores(save);
    stores.create('client-1', 'session-1', loaded);
    storeBackup(weightRepsDraft('12', '90'));

    expect(stores.open({ ...loaded, status: 'completed' }, NO_CATALOG)).toBeUndefined();
    expect(stores.get('session-1')).toBeUndefined();
    expect(storage.items.has(BACKUP_KEY)).toBe(false);
  });

  it('первое открытие без копии — факт с сервера без запроса', () => {
    const store = new WorkoutFactStores(save).open(loaded, NO_CATALOG);

    expect(store?.drafts[0]?.sets[0]?.values).toEqual({ weight: '80.5', reps: '8' });
    expect(store?.status.text).toBe('Сохранено');
    expect(calls).toHaveLength(0);
  });

  it('копия приводится к нынешним мерам и уходит', () => {
    storeBackup(weightRepsDraft('12', '90'));

    const store = new WorkoutFactStores(save).open(sessionWithMeasures(squatReps), NO_CATALOG);

    expect(store?.drafts[0]).toMatchObject({ measures: [reps], sets: [{ values: { reps: '12' } }] });
    expect(sentSets()[0]?.values).toEqual([{ measureId: 'reps', value: 12 }]);
  });

  it('копия, в которой менялась только убранная мера: отправлять нечего, копия удаляется', () => {
    storeBackup(weightRepsDraft('8', '90'));

    const store = new WorkoutFactStores(save).open(sessionWithMeasures(squatReps), NO_CATALOG);

    expect(store?.status.text).toBe('Сохранено');
    expect(calls).toHaveLength(0);
    expect(storage.items.has(BACKUP_KEY)).toBe(false);
  });

  it('возврат, когда всё подтверждено: стор создаётся заново из ответа', () => {
    const stores = new WorkoutFactStores(save);
    const previous = stores.create('client-1', 'session-1', loaded);
    const settled = stores.getSettledDrafts('session-1');
    expect(settled).toBe(previous.drafts);

    const next = stores.open(sessionWithMeasures({ measure: reps, value: 9 }), NO_CATALOG, settled);

    expect(next).not.toBe(previous);
    expect(next?.drafts[0]?.sets[0]?.values).toEqual({ reps: '9' });
  });

  it('возврат с несохранённым: тот же стор, ввод в оставшейся мере уходит', async () => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', loaded);
    store.setDrafts(withSetValues(store, 0, { reps: '12', weight: '90' }), 'immediate');
    await fail(new TypeError('Failed to fetch'));
    const settled = stores.getSettledDrafts('session-1');
    expect(settled).toBeUndefined();

    expect(stores.open(sessionWithMeasures(squatReps), NO_CATALOG, settled)).toBe(store);
    expect(calls).toHaveLength(2);
    expect(sentSets()[0]?.values).toEqual([{ measureId: 'reps', value: 12 }]);
    await respondWith([reps]);
    expect(store.status.text).toBe('Сохранено');
  });

  it('сохранение шло до запроса тренировки и закончилось до ответа: стор не пересоздаётся', async () => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', loaded);
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    const settled = stores.getSettledDrafts('session-1');
    await respond();
    expect(store.settled).toBe(true);

    // Ответ прочитан до сохранения: в нём прежние повторы.
    expect(stores.open(loaded, NO_CATALOG, settled)).toBe(store);
    expect(store.drafts[0]?.sets[0]?.values).toEqual({ weight: '80.5', reps: '12' });
    expect(store.status.text).toBe('Сохранено');
  });

  it('правка за время запроса тренировки: стор не пересоздаётся', async () => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', loaded);
    const settled = stores.getSettledDrafts('session-1');
    store.setDrafts(withSetValues(store, 0, { reps: '12' }), 'immediate');
    await respond();

    expect(stores.open(loaded, NO_CATALOG, settled)).toBe(store);
    expect(store.drafts[0]?.sets[0]?.values.reps).toBe('12');
  });

  it('отказ из-за убранной меры, которую только и меняли: «Сохранено» без запроса, следующая правка уходит', async () => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', loaded);
    store.setDrafts(withSetValues(store, 0, { weight: '90' }), 'immediate');
    await fail(new ApiError(400, { error: 'У упражнения «Присед» нет меры «Вес»' }));

    stores.open(sessionWithMeasures(squatReps), NO_CATALOG, stores.getSettledDrafts('session-1'));
    expect(store.status.text).toBe('Сохранено');
    expect(calls).toHaveLength(1);
    expect(storage.items.has(BACKUP_KEY)).toBe(false);

    store.setDrafts(withSetValues(store, 0, { reps: '9' }), 'immediate');
    expect(calls).toHaveLength(2);
    expect(sentSets()[0]?.values).toEqual([{ measureId: 'reps', value: 9 }]);
  });

  it('верное время из копии принимает вид «м:сс» и уходит', () => {
    storeBackup({ time: '90' }, [time]);

    const store = new WorkoutFactStores(save).open(plankSession(60), NO_CATALOG);

    expect(store?.drafts[0]?.sets[0]?.values).toEqual({ time: '1:30' });
    expect(calls).toHaveLength(1);
    expect(sentSets()[0]?.values).toEqual([{ measureId: 'time', value: 90 }]);
  });

  it('неверное время из копии остаётся как введено', () => {
    storeBackup({ time: '1:5' }, [time]);

    const store = new WorkoutFactStores(save).open(plankSession(60), NO_CATALOG);

    expect(store?.drafts[0]?.sets[0]?.values).toEqual({ time: '1:5' });
    expect(calls).toHaveLength(0);
  });

  it.each([
    ['90', '1:30'],
    ['1:5', '1:5']
  ])('возврат к оставшемуся стору: время %j — %j', (text, shown) => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', plankSession(60));
    store.setDrafts(withSetValues(store, 0, { time: text }), 'typing');

    expect(stores.open(plankSession(60), NO_CATALOG, stores.getSettledDrafts('session-1'))).toBe(store);
    expect(store.drafts[0]?.sets[0]?.values).toEqual({ time: shown });
  });

  it('смена одной записи времени не снимает отказ 400', async () => {
    const stores = new WorkoutFactStores(save);
    const store = stores.create('client-1', 'session-1', plankSession(60));
    store.setDrafts(withSetValues(store, 0, { time: '90' }), 'immediate');
    await fail(new ApiError(400, { error: 'Некорректный подход' }));
    const rejected = store.status;

    stores.open(plankSession(60), NO_CATALOG, stores.getSettledDrafts('session-1'));

    expect(store.drafts[0]?.sets[0]?.values).toEqual({ time: '1:30' });
    expect(store.status).toEqual(rejected);
    expect(calls).toHaveLength(1);
  });
});
