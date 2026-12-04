import { describe, expect, it } from 'vitest';

import { ApiError } from '../api/api.models.ts';
import type { ConfirmedSet, DraftExercise, DraftSet, SaveError } from './workoutFact.models.ts';
import {
  applySavedIds,
  buildAutosavePayload,
  classifySaveError,
  describeSaveStatus,
  getRejectedFactsMessage,
  isBlankNewSet,
  retryDelay,
  stripBlankNewSets,
  toConfirmedSets,
  toDraftExercises,
  toSessionPayload,
  validateDrafts
} from './workoutFact.utils.ts';
import type { WorkoutSession, WorkoutSessionSet } from './workoutSessions.models.ts';

const target = { reps: 8, weightKg: 80.5 };

function savedSet(id: string, reps: string, weightKg: string, overrides: Partial<DraftSet> = {}): DraftSet {
  return { key: id, id, reps, weightKg, status: 'pending', target, ...overrides };
}

function newSet(key: string, reps: string, weightKg: string): DraftSet {
  return { key, reps, weightKg, status: 'done', target: null };
}

function exercise(exerciseName: string, sets: DraftSet[]): DraftExercise {
  return { exerciseId: `${exerciseName}-id`, exerciseName, sets };
}

function confirmedOf(entries: Record<string, ConfirmedSet>): ReadonlyMap<string, ConfirmedSet> {
  return new Map(Object.entries(entries));
}

function sessionSet(id: string, reps: number, weightKg: number): WorkoutSessionSet {
  return { id, reps, weightKg, status: 'done', target: null };
}

function session(exercises: { readonly name: string; readonly sets: WorkoutSessionSet[] }[]): WorkoutSession {
  return {
    id: 'session',
    clientId: 'client',
    splitTag: 'ноги',
    status: 'in_progress',
    startedAt: '2026-01-01T10:00:00.000Z',
    plan: null,
    exercises: exercises.map(({ name, sets }) => ({ exerciseId: `${name}-id`, exerciseName: name, sets }))
  };
}

describe('toDraftExercises', () => {
  it('ключ подхода с сервера — его id, значения — строки', () => {
    expect(toDraftExercises(session([{ name: 'Присед', sets: [sessionSet('s1', 8, 80.5)] }]))).toEqual([
      {
        exerciseId: 'Присед-id',
        exerciseName: 'Присед',
        sets: [{ key: 's1', id: 's1', reps: '8', weightKg: '80.5', status: 'done', target: null }]
      }
    ]);
  });
});

describe('toConfirmedSets и toSessionPayload', () => {
  const loaded = session([
    { name: 'Присед', sets: [sessionSet('s1', 8, 80.5), sessionSet('s2', 10, 82.5)] },
    { name: 'Жим', sets: [] }
  ]);

  it('подтверждённые значения по id подхода', () => {
    expect(toConfirmedSets(loaded)).toEqual(
      confirmedOf({
        s1: { reps: 8, weightKg: 80.5, status: 'done' },
        s2: { reps: 10, weightKg: 82.5, status: 'done' }
      })
    );
  });

  it('факт с сервера в виде тела сохранения, упражнение без подходов остаётся', () => {
    expect(toSessionPayload(loaded)).toEqual({
      exercises: [
        {
          exerciseId: 'Присед-id',
          sets: [
            { id: 's1', reps: 8, weightKg: 80.5, status: 'done' },
            { id: 's2', reps: 10, weightKg: 82.5, status: 'done' }
          ]
        },
        { exerciseId: 'Жим-id', sets: [] }
      ]
    });
  });

  it('тело неизменённого черновика совпадает с телом факта с сервера', () => {
    const { payload } = buildAutosavePayload(toDraftExercises(loaded), toConfirmedSets(loaded));

    expect(JSON.stringify(payload)).toBe(JSON.stringify(toSessionPayload(loaded)));
  });
});

describe('isBlankNewSet и stripBlankNewSets', () => {
  it('незаполнен только новый подход с обоими пустыми полями', () => {
    expect(isBlankNewSet(newSet('n1', ' ', ''))).toBe(true);
    expect(isBlankNewSet(newSet('n1', '5', ''))).toBe(false);
    expect(isBlankNewSet(savedSet('s1', '', ''))).toBe(false);
  });

  it('копия не содержит незаполненных новых подходов', () => {
    const drafts = [exercise('Присед', [savedSet('s1', '', ''), newSet('n1', '', ''), newSet('n2', '6', '')])];

    expect(stripBlankNewSets(drafts)).toEqual([exercise('Присед', [savedSet('s1', '', ''), newSet('n2', '6', '')])]);
  });
});

describe('buildAutosavePayload', () => {
  const confirmed = confirmedOf({
    s1: { reps: 8, weightKg: 80.5, status: 'pending' },
    s2: { reps: 10, weightKg: 82.5, status: 'pending' }
  });

  it('корректный подход уходит с текущими значениями и состоянием', () => {
    const result = buildAutosavePayload(
      [exercise('Присед', [savedSet('s1', ' 12 ', '85', { status: 'done' })])],
      confirmed
    );

    expect(result).toEqual({
      payload: {
        exercises: [{ exerciseId: 'Присед-id', sets: [{ id: 's1', reps: 12, weightKg: 85, status: 'done' }] }]
      },
      newSetKeys: [],
      invalidKeys: {}
    });
  });

  it('некорректный подход с id уходит последним подтверждённым видом, остальные — текущим', () => {
    const result = buildAutosavePayload(
      [exercise('Присед', [savedSet('s1', '', '80.5', { status: 'done' }), savedSet('s2', '10', '90')])],
      confirmed
    );

    expect(result.payload.exercises[0]?.sets).toEqual([
      { id: 's1', reps: 8, weightKg: 80.5, status: 'pending' },
      { id: 's2', reps: 10, weightKg: 90, status: 'pending' }
    ]);
    expect(result.invalidKeys).toEqual({ s1: ['reps'] });
    expect(result.firstInvalid).toEqual({
      exercisePosition: 0,
      setPosition: 0,
      exerciseName: 'Присед',
      reason: 'reps'
    });
  });

  it('некорректный подход с id без подтверждённого значения пропускается', () => {
    const result = buildAutosavePayload([exercise('Присед', [savedSet('unknown', '0', '80')])], confirmed);

    expect(result.payload.exercises[0]?.sets).toEqual([]);
    expect(result.invalidKeys).toEqual({ unknown: ['reps'] });
  });

  it('некорректный новый подход пропускается и называется первым некорректным', () => {
    const result = buildAutosavePayload(
      [exercise('Присед', [savedSet('s1', '8', '80.5'), newSet('n1', '6', '')])],
      confirmed
    );

    expect(result.payload.exercises[0]?.sets).toEqual([{ id: 's1', reps: 8, weightKg: 80.5, status: 'pending' }]);
    expect(result.newSetKeys).toEqual([]);
    expect(result.invalidKeys).toEqual({ n1: ['weightKg'] });
    expect(result.firstInvalid).toEqual({
      exercisePosition: 0,
      setPosition: 1,
      exerciseName: 'Присед',
      reason: 'weightKg'
    });
  });

  it('незаполненный новый подход пропускается без firstInvalid и подсветки', () => {
    const result = buildAutosavePayload(
      [exercise('Присед', [savedSet('s1', '8', '80.5')]), exercise('Тяга', [newSet('n1', '', '  ')])],
      confirmed
    );

    expect(result.payload.exercises).toEqual([
      { exerciseId: 'Присед-id', sets: [{ id: 's1', reps: 8, weightKg: 80.5, status: 'pending' }] },
      { exerciseId: 'Тяга-id', sets: [] }
    ]);
    expect(result.firstInvalid).toBeUndefined();
    expect(result.invalidKeys).toEqual({});
  });

  it('newSetKeys — позиции новых подходов в теле, а не в черновике', () => {
    const result = buildAutosavePayload(
      [
        exercise('Присед', [savedSet('s1', '', ''), newSet('n0', '', ''), newSet('n1', '6', '70')]),
        exercise('Жим', [newSet('bad', 'x', '40'), newSet('n2', '5', '40')])
      ],
      confirmed
    );

    expect(result.newSetKeys).toEqual([
      { exercisePosition: 0, setPosition: 1, key: 'n1' },
      { exercisePosition: 1, setPosition: 0, key: 'n2' }
    ]);
    expect(result.payload.exercises[1]?.sets).toEqual([{ reps: 5, weightKg: 40, status: 'done' }]);
  });

  it('причины по полям: повторы — положительное целое, вес — неотрицательное число', () => {
    const result = buildAutosavePayload(
      [
        exercise('Присед', [
          newSet('zero', '0', '10'),
          newSet('fraction', '1.5', '10'),
          newSet('negative', '5', '-1'),
          newSet('text', '5', 'abc'),
          newSet('both', '', '-2'),
          newSet('ok', '5', '0')
        ])
      ],
      new Map()
    );

    expect(result.invalidKeys).toEqual({
      zero: ['reps'],
      fraction: ['reps'],
      negative: ['weightKg'],
      text: ['weightKg'],
      both: ['reps', 'weightKg']
    });
    expect(result.firstInvalid?.setPosition).toBe(0);
    expect(result.payload.exercises[0]?.sets).toEqual([{ reps: 5, weightKg: 0, status: 'done' }]);
  });

  it('первый некорректный — по порядку упражнений и подходов, повторы раньше веса', () => {
    const result = buildAutosavePayload(
      [exercise('Присед', [savedSet('s1', '8', '80.5')]), exercise('Жим', [newSet('n1', '', '-1')])],
      confirmed
    );

    expect(result.firstInvalid).toEqual({ exercisePosition: 1, setPosition: 0, exerciseName: 'Жим', reason: 'reps' });
  });
});

describe('validateDrafts', () => {
  it('корректный черновик — тело и ключи новых подходов', () => {
    expect(
      validateDrafts([exercise('Присед', [savedSet('s1', '12', '80.5', { status: 'done' }), newSet('n1', '6', '70')])])
    ).toEqual({
      ok: true,
      payload: {
        exercises: [
          {
            exerciseId: 'Присед-id',
            sets: [
              { id: 's1', reps: 12, weightKg: 80.5, status: 'done' },
              { reps: 6, weightKg: 70, status: 'done' }
            ]
          }
        ]
      },
      newSetKeys: [{ exercisePosition: 0, setPosition: 1, key: 'n1' }]
    });
  });

  it('некорректные повторы — текст с упражнением и его позиция', () => {
    expect(
      validateDrafts([exercise('Присед', [savedSet('s1', '8', '80.5')]), exercise('Жим', [savedSet('s2', '0', '40')])])
    ).toEqual({ ok: false, error: 'Повторы для «Жим» должны быть положительным целым числом', exercisePosition: 1 });
  });

  it('некорректный вес — текст про вес', () => {
    expect(validateDrafts([exercise('Присед', [savedSet('s1', '8', '-1')])])).toEqual({
      ok: false,
      error: 'Вес для «Присед» должен быть неотрицательным числом',
      exercisePosition: 0
    });
  });

  it('незаполненный новый подход при завершении — ошибка', () => {
    expect(validateDrafts([exercise('Тяга', [newSet('n1', '', '')])])).toEqual({
      ok: false,
      error: 'Повторы для «Тяга» должны быть положительным целым числом',
      exercisePosition: 0
    });
  });

  it('пустая тренировка корректна', () => {
    expect(validateDrafts([])).toEqual({ ok: true, payload: { exercises: [] }, newSetKeys: [] });
  });
});

describe('getRejectedFactsMessage', () => {
  it('400 с текстом сервера — текст с подсказкой перезагрузить', () => {
    expect(getRejectedFactsMessage(new ApiError(400, { error: 'Некорректный подход' }))).toBe(
      'Некорректный подход. Перезагрузите тренировку, чтобы получить актуальные подходы'
    );
  });

  it('другая ошибка или 400 без текста — нет текста', () => {
    expect(getRejectedFactsMessage(new ApiError(500, { error: 'Сбой' }))).toBeUndefined();
    expect(getRejectedFactsMessage(new ApiError(400, { error: '' }))).toBeUndefined();
    expect(getRejectedFactsMessage(new ApiError(400, 'текст'))).toBeUndefined();
    expect(getRejectedFactsMessage(new ApiError(400, null))).toBeUndefined();
    expect(getRejectedFactsMessage(new Error('сеть'))).toBeUndefined();
  });
});

describe('applySavedIds', () => {
  const response = session([
    { name: 'Присед', sets: [sessionSet('s1', 8, 80.5), sessionSet('new-1', 6, 70)] },
    { name: 'Жим', sets: [sessionSet('new-2', 5, 40)] }
  ]);
  const newSetKeys = [
    { exercisePosition: 0, setPosition: 1, key: 'n1' },
    { exercisePosition: 1, setPosition: 0, key: 'n2' }
  ];

  it('новые подходы получают id по ключу, значения в полях не меняются', () => {
    const drafts = [
      exercise('Присед', [savedSet('s1', '8', '80.5'), newSet('n1', '7', '70')]),
      exercise('Жим', [newSet('n2', '5', '45')])
    ];

    expect(applySavedIds(drafts, newSetKeys, response)).toEqual([
      exercise('Присед', [savedSet('s1', '8', '80.5'), { ...newSet('n1', '7', '70'), id: 'new-1' }]),
      exercise('Жим', [{ ...newSet('n2', '5', '45'), id: 'new-2' }])
    ]);
  });

  it('ключ находится и после перестановки упражнений за время запроса', () => {
    const drafts = [exercise('Жим', [newSet('n2', '5', '40')]), exercise('Присед', [newSet('n1', '6', '70')])];

    expect(applySavedIds(drafts, newSetKeys, response)).toEqual([
      exercise('Жим', [{ ...newSet('n2', '5', '40'), id: 'new-2' }]),
      exercise('Присед', [{ ...newSet('n1', '6', '70'), id: 'new-1' }])
    ]);
  });

  it('подход, удалённый за время запроса, пропускается; прочие упражнения не пересоздаются', () => {
    const untouched = exercise('Присед', [savedSet('s1', '8', '80.5')]);
    const drafts = [untouched, exercise('Жим', [newSet('n2', '5', '40')])];

    const next = applySavedIds(drafts, newSetKeys, response);

    expect(next[0]).toBe(untouched);
    expect(next[1]?.sets).toEqual([{ ...newSet('n2', '5', '40'), id: 'new-2' }]);
  });

  it('подход с id не меняется', () => {
    const drafts = [exercise('Присед', [{ ...newSet('n1', '6', '70'), id: 'old' }])];

    expect(applySavedIds(drafts, newSetKeys, response)).toBe(drafts);
  });

  it('без новых подходов — тот же массив', () => {
    const drafts = [exercise('Присед', [savedSet('s1', '8', '80.5')])];

    expect(applySavedIds(drafts, [], response)).toBe(drafts);
  });

  it('позиции нет в ответе — подход остаётся без id', () => {
    const drafts = [exercise('Присед', [newSet('n9', '6', '70')])];

    expect(applySavedIds(drafts, [{ exercisePosition: 5, setPosition: 0, key: 'n9' }], response)).toBe(drafts);
  });
});

describe('classifySaveError', () => {
  it.each([408, 429, 500, 502, 503])('%i — сбой связи', status => {
    expect(classifySaveError(new ApiError(status, undefined))).toEqual({ reason: 'network' });
  });

  it('не ApiError — сбой связи', () => {
    expect(classifySaveError(new TypeError('Failed to fetch'))).toEqual({ reason: 'network' });
  });

  it.each([401, 403])('%i — нужно войти снова', status => {
    expect(classifySaveError(new ApiError(status, { error: 'forbidden' }))).toEqual({ reason: 'auth' });
  });

  it('404 — тренировка отменена', () => {
    expect(classifySaveError(new ApiError(404, { error: 'not_found' }))).toEqual({ reason: 'cancelled' });
  });

  it('409 — тренировка завершена', () => {
    expect(classifySaveError(new ApiError(409, { error: 'workout_session_completed' }))).toEqual({
      reason: 'completed'
    });
  });

  it('400 — отказ с текстом сервера, помогает перезагрузка', () => {
    expect(classifySaveError(new ApiError(400, { error: 'Некорректный подход' }))).toEqual({
      reason: 'rejected',
      message: 'Некорректный подход. Перезагрузите тренировку, чтобы получить актуальные подходы',
      reloadable: true
    });
  });

  it('400 без текста — общий текст', () => {
    expect(classifySaveError(new ApiError(400, undefined))).toEqual({
      reason: 'rejected',
      message: 'Не удалось сохранить факт тренировки',
      reloadable: true
    });
  });

  it.each([402, 410, 413, 422])('прочие 4xx (%i) — отказ с общим текстом без перезагрузки', status => {
    expect(classifySaveError(new ApiError(status, { error: 'x' }))).toEqual({
      reason: 'rejected',
      message: 'Не удалось сохранить факт тренировки',
      reloadable: false
    });
  });
});

describe('retryDelay', () => {
  it('2 → 4 → 8 → 16 → 30 → 30 с', () => {
    expect([0, 1, 2, 3, 4, 5, 10].map(attempt => retryDelay(attempt))).toEqual([
      2000, 4000, 8000, 16_000, 30_000, 30_000, 30_000
    ]);
  });
});

describe('describeSaveStatus', () => {
  const firstInvalid = { exercisePosition: 0, setPosition: 0, exerciseName: 'Присед', reason: 'reps' } as const;
  const rejected: SaveError = { reason: 'rejected', message: 'Некорректный подход. Перезагрузите', reloadable: true };

  it('без изменений — «Сохранено»', () => {
    expect(describeSaveStatus({ pending: false })).toEqual({ kind: 'saved', text: 'Сохранено' });
  });

  it('есть неподтверждённое — «Сохраняется…»', () => {
    expect(describeSaveStatus({ pending: true })).toEqual({ kind: 'saving', text: 'Сохраняется…' });
  });

  it('некорректный подход — упражнение, номер подхода и причина', () => {
    expect(describeSaveStatus({ pending: true, firstInvalid })).toEqual({
      kind: 'unsaved',
      text: 'Не сохранено: «Присед», подход 1 — повторы должны быть положительным целым числом'
    });
    expect(
      describeSaveStatus({ pending: false, firstInvalid: { ...firstInvalid, setPosition: 2, reason: 'weightKg' } })
    ).toEqual({ kind: 'unsaved', text: 'Не сохранено: «Присед», подход 3 — вес должен быть неотрицательным числом' });
  });

  it('сбой связи важнее некорректного подхода, действие «Повторить»', () => {
    expect(describeSaveStatus({ pending: true, firstInvalid, error: { reason: 'network' } })).toEqual({
      kind: 'unsaved',
      text: 'Не сохранено: нет связи с сервером. Повторим автоматически',
      action: { kind: 'retry', label: 'Повторить' }
    });
  });

  it('отказ 400 — текст сервера и «Перезагрузить тренировку»', () => {
    expect(describeSaveStatus({ pending: true, firstInvalid, error: rejected })).toEqual({
      kind: 'unsaved',
      text: 'Не сохранено: Некорректный подход. Перезагрузите',
      action: { kind: 'reload', label: 'Перезагрузить тренировку' }
    });
  });

  it('прочий отказ — без действия', () => {
    expect(
      describeSaveStatus({
        pending: true,
        error: { reason: 'rejected', message: 'Не удалось сохранить факт тренировки', reloadable: false }
      })
    ).toEqual({ kind: 'unsaved', text: 'Не сохранено: Не удалось сохранить факт тренировки' });
  });

  it('тренировка завершена — «Перезагрузить тренировку»', () => {
    expect(describeSaveStatus({ pending: true, error: { reason: 'completed' } })).toEqual({
      kind: 'unsaved',
      text: 'Не сохранено: тренировка уже завершена',
      action: { kind: 'reload', label: 'Перезагрузить тренировку' }
    });
  });

  it('тренировка отменена — «Закрыть вкладку»', () => {
    expect(describeSaveStatus({ pending: false, firstInvalid, error: { reason: 'cancelled' } })).toEqual({
      kind: 'unsaved',
      text: 'Не сохранено: тренировка отменена',
      action: { kind: 'close', label: 'Закрыть вкладку' }
    });
  });

  it('вход больше не действует — «Войти снова»', () => {
    expect(describeSaveStatus({ pending: true, error: { reason: 'auth' } })).toEqual({
      kind: 'unsaved',
      text: 'Не сохранено: нужно войти снова',
      action: { kind: 'login', label: 'Войти снова' }
    });
  });
});
