import { describe, expect, it } from 'vitest';

import { ApiError } from '../api/api.models.ts';
import { defaultMeasures, type Measure } from '../exercises/exerciseMeasures.models.ts';
import {
  reps,
  time,
  weight,
  weightRepsDraft,
  weightRepsInput,
  weightRepsValues
} from '../setValues/setValues.fixtures.ts';
import type { DraftValues } from '../setValues/setValues.models.ts';
import { insertSetCopy } from '../setValues/setValues.utils.ts';
import type { AutosaveBody, ConfirmedSet, DraftExercise, DraftSet, SaveError } from './workoutFact.models.ts';
import {
  alignConfirmedMeasures,
  alignDraftMeasures,
  applySavedIds,
  buildAutosavePayload,
  classifySaveError,
  createUnplannedSet,
  describeSaveStatus,
  getRejectedFactsMessage,
  isBlankNewSet,
  normalizeDrafts,
  retryDelay,
  stripBlankNewSets,
  toConfirmedSets,
  toDraftExercises,
  toSessionPayload,
  validateDrafts
} from './workoutFact.utils.ts';
import type { WorkoutSession, WorkoutSessionSet, WorkoutSessionSetStatus } from './workoutSessions.models.ts';

const target = { values: weightRepsValues(8, 80.5) };
const amplitude: Measure = { id: 'custom-1', name: 'Амплитуда', unit: 'см', kind: 'decimal' };

function savedSet(id: string, reps: string, weightKg: string, overrides: Partial<DraftSet> = {}): DraftSet {
  return { key: id, id, values: weightRepsDraft(reps, weightKg), status: 'pending', target, ...overrides };
}

function newSet(key: string, reps: string, weightKg: string): DraftSet {
  return { key, values: weightRepsDraft(reps, weightKg), status: 'done', target: null };
}

function exercise(
  exerciseName: string,
  sets: DraftSet[],
  measures: readonly Measure[] = defaultMeasures
): DraftExercise {
  return { exerciseId: `${exerciseName}-id`, exerciseName, measures, sets };
}

function confirmedOf(entries: Record<string, ConfirmedSet>): ReadonlyMap<string, ConfirmedSet> {
  return new Map(Object.entries(entries));
}

function sessionSet(id: string, reps: number, weightKg: number): WorkoutSessionSet {
  return { id, values: weightRepsValues(reps, weightKg), status: 'done', target: null };
}

type SessionExercise = {
  readonly name: string;
  readonly sets: WorkoutSessionSet[];
  readonly measures?: readonly Measure[];
};

function session(exercises: readonly SessionExercise[]): WorkoutSession {
  return {
    id: 'session',
    clientId: 'client',
    splitTag: 'ноги',
    status: 'in_progress',
    startedAt: '2026-01-01T10:00:00.000Z',
    plan: null,
    exercises: exercises.map(({ name, sets, measures = defaultMeasures }) => ({
      exerciseId: `${name}-id`,
      exerciseName: name,
      measures,
      sets
    }))
  };
}

describe('toDraftExercises', () => {
  it('ключ подхода с сервера — его id, значения — строки', () => {
    expect(toDraftExercises(session([{ name: 'Присед', sets: [sessionSet('s1', 8, 80.5)] }]))).toEqual([
      {
        exerciseId: 'Присед-id',
        exerciseName: 'Присед',
        measures: defaultMeasures,
        sets: [{ key: 's1', id: 's1', values: { weight: '80.5', reps: '8' }, status: 'done', target: null }]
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
        s1: { values: weightRepsValues(8, 80.5), status: 'done' },
        s2: { values: weightRepsValues(10, 82.5), status: 'done' }
      })
    );
  });

  it('факт с сервера в виде тела сохранения, упражнение без подходов остаётся', () => {
    expect(toSessionPayload(loaded)).toEqual({
      exercises: [
        {
          exerciseId: 'Присед-id',
          sets: [
            { id: 's1', values: weightRepsInput(8, 80.5), status: 'done' },
            { id: 's2', values: weightRepsInput(10, 82.5), status: 'done' }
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

describe('createUnplannedSet', () => {
  it('подход вне плана: выполнен, без цели и id', () => {
    const set = createUnplannedSet('n1', weightRepsDraft('', '80.5'));

    expect(set).toEqual({ key: 'n1', values: { weight: '80.5', reps: '' }, status: 'done', target: null });
    expect(set).not.toHaveProperty('id');
  });

  it.each<WorkoutSessionSetStatus>(['pending', 'done', 'skipped'])(
    'копия подхода с плана в состоянии %s берёт только значения',
    status => {
      const planned = savedSet('s1', '8', '80.5', { status });
      const next = savedSet('s2', '5', '90');
      const sets = insertSetCopy([planned, next], 0, ({ values }) => createUnplannedSet('n1', values));

      expect(sets).toEqual([savedSet('s1', '8', '80.5', { status }), newSet('n1', '8', '80.5'), next]);
      expect(sets[0]).toBe(planned);
      expect(sets[1]).not.toHaveProperty('id');
    }
  );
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
    s1: { values: weightRepsValues(8, 80.5), status: 'pending' },
    s2: { values: weightRepsValues(10, 82.5), status: 'pending' }
  });

  it('корректный подход уходит с текущими значениями и состоянием', () => {
    const result = buildAutosavePayload(
      [exercise('Присед', [savedSet('s1', ' 12 ', '85', { status: 'done' })])],
      confirmed
    );

    expect(result).toEqual({
      payload: {
        exercises: [{ exerciseId: 'Присед-id', sets: [{ id: 's1', values: weightRepsInput(12, 85), status: 'done' }] }]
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
      { id: 's1', values: weightRepsInput(8, 80.5), status: 'pending' },
      { id: 's2', values: weightRepsInput(10, 90), status: 'pending' }
    ]);
    expect(result.invalidKeys).toEqual({ s1: ['reps'] });
    expect(result.firstInvalid).toEqual({
      exercisePosition: 0,
      setPosition: 0,
      exerciseName: 'Присед',
      hint: 'Повторы — целое число больше 0'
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

    expect(result.payload.exercises[0]?.sets).toEqual([
      { id: 's1', values: weightRepsInput(8, 80.5), status: 'pending' }
    ]);
    expect(result.newSetKeys).toEqual([]);
    expect(result.invalidKeys).toEqual({ n1: ['weight'] });
    expect(result.firstInvalid).toEqual({
      exercisePosition: 0,
      setPosition: 1,
      exerciseName: 'Присед',
      hint: 'Вес — число не меньше 0'
    });
  });

  it('незаполненный новый подход пропускается без firstInvalid и подсветки', () => {
    const result = buildAutosavePayload(
      [exercise('Присед', [savedSet('s1', '8', '80.5')]), exercise('Тяга', [newSet('n1', '', '  ')])],
      confirmed
    );

    expect(result.payload.exercises).toEqual([
      { exerciseId: 'Присед-id', sets: [{ id: 's1', values: weightRepsInput(8, 80.5), status: 'pending' }] },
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
    expect(result.payload.exercises[1]?.sets).toEqual([{ values: weightRepsInput(5, 40), status: 'done' }]);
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
      negative: ['weight'],
      text: ['weight'],
      both: ['weight', 'reps']
    });
    expect(result.firstInvalid?.setPosition).toBe(0);
    expect(result.payload.exercises[0]?.sets).toEqual([{ values: weightRepsInput(5, 0), status: 'done' }]);
  });

  it('первый некорректный — по порядку упражнений и подходов, подсказка — о первой мере', () => {
    const result = buildAutosavePayload(
      [exercise('Присед', [savedSet('s1', '8', '80.5')]), exercise('Жим', [newSet('n1', '', '-1')])],
      confirmed
    );

    expect(result.firstInvalid).toEqual({
      exercisePosition: 1,
      setPosition: 0,
      exerciseName: 'Жим',
      hint: 'Вес — число не меньше 0'
    });
  });
});

function timedSet(values: DraftValues, overrides: Partial<DraftSet> = {}): DraftSet {
  return { key: 's1', id: 's1', values, status: 'pending', target, ...overrides };
}

describe('buildAutosavePayload: любые меры и пустые значения', () => {
  const measures = [weight, reps, time];

  function confirmedTimed(status: WorkoutSessionSetStatus, time60: number | null): ReadonlyMap<string, ConfirmedSet> {
    return confirmedOf({ s1: { values: [...weightRepsValues(8, null), { measure: time, value: time60 }], status } });
  }

  function build(set: DraftSet, confirmed: ReadonlyMap<string, ConfirmedSet>): AutosaveBody {
    return buildAutosavePayload([exercise('Присед', [set], measures)], confirmed);
  }

  it('пустое и на сервере значение неотмеченного подхода не ошибка и уходит пустым', () => {
    const result = build(timedSet({ weight: '', reps: '10', time: '' }), confirmedTimed('pending', null));

    expect(result.invalidKeys).toEqual({});
    expect(result.payload.exercises[0]?.sets).toEqual([
      { id: 's1', values: [...weightRepsInput(10, null), { measureId: 'time', value: null }], status: 'pending' }
    ]);
  });

  it('пустое значение уже выполненного на сервере подхода не ошибка', () => {
    const set = timedSet({ weight: '', reps: '10', time: '' }, { status: 'done' });

    expect(build(set, confirmedTimed('done', null)).invalidKeys).toEqual({});
  });

  it('стёртое значение — ошибка', () => {
    const result = build(timedSet({ weight: '', reps: '', time: '1:00' }), confirmedTimed('pending', 60));

    expect(result.invalidKeys).toEqual({ s1: ['reps'] });
  });

  it('отметка выполненным с пустыми значениями — ошибка, первой называется первая мера', () => {
    const result = build(
      timedSet({ weight: '', reps: '8', time: '' }, { status: 'done' }),
      confirmedTimed('pending', null)
    );

    expect(result.invalidKeys).toEqual({ s1: ['weight', 'time'] });
    expect(result.firstInvalid?.hint).toBe('Вес — число не меньше 0');
    expect(result.payload.exercises[0]?.sets[0]?.status).toBe('pending');
  });

  it('время уходит секундами в порядке мер упражнения, разная запись — одно тело', () => {
    const bodies = ['90', '130', '1:30'].map(text =>
      build(timedSet({ time: text, reps: '10', weight: '5' }), confirmedTimed('pending', 60))
    );

    expect(bodies[0]?.payload.exercises[0]?.sets[0]?.values).toEqual([
      ...weightRepsInput(10, 5),
      { measureId: 'time', value: 90 }
    ]);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
  });

  it('новый подход со временем уходит целиком', () => {
    const added: DraftSet = {
      key: 'n1',
      values: { weight: '70', reps: '6', time: '45' },
      status: 'done',
      target: null
    };
    const result = build(added, new Map());

    expect(result.payload.exercises[0]?.sets).toEqual([
      { values: [...weightRepsInput(6, 70), { measureId: 'time', value: 45 }], status: 'done' }
    ]);
    expect(result.newSetKeys).toEqual([{ exercisePosition: 0, setPosition: 0, key: 'n1' }]);
    expect(result.invalidKeys).toEqual({});
  });

  it.each([
    ['1:75', 'Время — мм:сс, секунды от 00 до 59'],
    ['1:5', 'Время — мм:сс, секунды от 00 до 59'],
    ['0:00', 'Время — больше 0:00'],
    ['', 'Время — больше 0:00']
  ])('некорректное время %j: подход с id остаётся подтверждённым, новый не уходит', (text, hint) => {
    const values = { weight: '70', reps: '6', time: text };
    const saved = build(timedSet(values), confirmedTimed('pending', 60));

    expect(saved.payload.exercises[0]?.sets).toEqual([
      { id: 's1', values: [...weightRepsInput(8, null), { measureId: 'time', value: 60 }], status: 'pending' }
    ]);
    expect(saved.invalidKeys).toEqual({ s1: ['time'] });
    expect(saved.firstInvalid?.hint).toBe(hint);

    const added = build({ key: 'n1', values, status: 'done', target: null }, new Map());
    expect(added.payload.exercises[0]?.sets).toEqual([]);
    expect(added.newSetKeys).toEqual([]);
    expect(added.invalidKeys).toEqual({ n1: ['time'] });
    expect(added.firstInvalid?.hint).toBe(hint);
  });

  it('ошибки идут по порядку мер упражнения', () => {
    const set: DraftSet = {
      key: 'n1',
      values: { 'custom-1': '0', time: '1:5', reps: '1.5', weight: '-1' },
      status: 'done',
      target: null
    };
    const result = buildAutosavePayload([exercise('Махи', [set], [time, amplitude, reps, weight])], new Map());

    expect(result.invalidKeys).toEqual({ n1: ['time', 'custom-1', 'reps', 'weight'] });
    expect(result.firstInvalid?.hint).toBe('Время — мм:сс, секунды от 00 до 59');
  });

  it('новый подход с пустой добавленной мерой не уходит, остальной факт уходит', () => {
    const added: DraftSet = { key: 'n1', values: { weight: '70', reps: '6', time: '' }, status: 'done', target: null };
    const result = buildAutosavePayload(
      [exercise('Присед', [timedSet({ weight: '', reps: '10', time: '1:00' }), added], measures)],
      confirmedTimed('pending', 60)
    );

    expect(result.payload.exercises[0]?.sets.map(({ id }) => id)).toEqual(['s1']);
    expect(result.newSetKeys).toEqual([]);
    expect(result.firstInvalid).toEqual({
      exercisePosition: 0,
      setPosition: 1,
      exerciseName: 'Присед',
      hint: 'Время — больше 0:00'
    });
  });

  it('новый подход без единого значения не заполнен при любых мерах', () => {
    const blank: DraftSet = { key: 'n1', values: { time: '' }, status: 'done', target: null };

    expect(isBlankNewSet(blank)).toBe(true);
    expect(isBlankNewSet({ ...blank, values: { time: '', reps: '5' } })).toBe(false);
  });

  it('подход упражнения с одними повторами уходит с одним значением', () => {
    const pushup: DraftSet = { key: 'n1', values: { reps: '15' }, status: 'done', target: null };

    expect(
      buildAutosavePayload([exercise('Отжимания', [pushup], [reps])], new Map()).payload.exercises[0]?.sets
    ).toEqual([{ values: [{ measureId: 'reps', value: 15 }], status: 'done' }]);
  });
});

describe('validateDrafts', () => {
  const confirmed = confirmedOf({ s1: { values: weightRepsValues(8, 80.5), status: 'pending' } });

  it('корректный черновик — тело и ключи новых подходов', () => {
    expect(
      validateDrafts(
        [exercise('Присед', [savedSet('s1', '12', '80.5', { status: 'done' }), newSet('n1', '6', '70')])],
        confirmed
      )
    ).toEqual({
      ok: true,
      payload: {
        exercises: [
          {
            exerciseId: 'Присед-id',
            sets: [
              { id: 's1', values: weightRepsInput(12, 80.5), status: 'done' },
              { values: weightRepsInput(6, 70), status: 'done' }
            ]
          }
        ]
      },
      newSetKeys: [{ exercisePosition: 0, setPosition: 1, key: 'n1' }]
    });
  });

  it('некорректные повторы — текст с упражнением и его позиция', () => {
    expect(
      validateDrafts(
        [exercise('Присед', [savedSet('s1', '8', '80.5')]), exercise('Жим', [savedSet('s2', '0', '40')])],
        confirmed
      )
    ).toEqual({ ok: false, error: '«Жим»: Повторы — целое число больше 0', exercisePosition: 1 });
  });

  it('некорректный вес — текст про вес', () => {
    expect(validateDrafts([exercise('Присед', [savedSet('s1', '8', '-1')])], confirmed)).toEqual({
      ok: false,
      error: '«Присед»: Вес — число не меньше 0',
      exercisePosition: 0
    });
  });

  it('незаполненный новый подход при завершении — ошибка', () => {
    expect(validateDrafts([exercise('Тяга', [newSet('n1', '', '')])], confirmed)).toEqual({
      ok: false,
      error: '«Тяга»: Вес — число не меньше 0',
      exercisePosition: 0
    });
  });

  it('новый подход с пустым временем — текст про время', () => {
    const added: DraftSet = { key: 'n1', values: { reps: '6', time: '' }, status: 'done', target: null };

    expect(validateDrafts([exercise('Присед', [added], [reps, time])], confirmed)).toEqual({
      ok: false,
      error: '«Присед»: Время — больше 0:00',
      exercisePosition: 0
    });
  });

  it('значение, пустое и на сервере, завершению не мешает', () => {
    const empty = confirmedOf({ s1: { values: weightRepsValues(15, null), status: 'done' } });

    expect(
      validateDrafts([exercise('Отжимания', [savedSet('s1', '15', '', { status: 'done' })])], empty)
    ).toMatchObject({ ok: true });
    expect(validateDrafts([exercise('Отжимания', [savedSet('s1', '15', '')])], confirmed)).toMatchObject({ ok: false });
  });

  it('пустая тренировка корректна', () => {
    expect(validateDrafts([], confirmed)).toEqual({ ok: true, payload: { exercises: [] }, newSetKeys: [] });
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

describe('normalizeDrafts', () => {
  const hold: Measure = { id: 'custom-2', name: 'Удержание', kind: 'time' };

  it('верное время принимает вид «м:сс», неверное и остальные меры не меняются', () => {
    const measures = [weight, time, hold];
    const drafts = [
      exercise(
        'Планка',
        [
          timedSet({ weight: '90', time: '90', 'custom-2': '10000' }),
          timedSet({ weight: ' 5 ', time: '1:5', 'custom-2': '' }, { key: 'n1', id: undefined })
        ],
        measures
      ),
      exercise('Вис', [], measures)
    ];

    expect(normalizeDrafts(drafts)).toEqual([
      exercise(
        'Планка',
        [
          timedSet({ weight: '90', time: '1:30', 'custom-2': '100:00' }),
          timedSet({ weight: ' 5 ', time: '1:5', 'custom-2': '' }, { key: 'n1', id: undefined })
        ],
        measures
      ),
      exercise('Вис', [], measures)
    ]);
    expect(normalizeDrafts([])).toEqual([]);
  });
});

describe('alignDraftMeasures', () => {
  const timedServerSet: WorkoutSessionSet = {
    id: 's1',
    values: [
      { measure: reps, value: 8 },
      { measure: time, value: 60 }
    ],
    status: 'pending',
    target: {
      values: [
        { measure: reps, value: 8 },
        { measure: time, value: 45 }
      ]
    }
  };
  const timedSession = session([{ name: 'Присед', sets: [timedServerSet], measures: [reps, time] }]);

  it('нечего менять — тот же массив', () => {
    const loaded = session([{ name: 'Присед', sets: [sessionSet('s1', 8, 80.5)] }]);
    const drafts = [exercise('Присед', [savedSet('s1', '12', '90', { target: null }), newSet('n1', '', '')])];

    expect(alignDraftMeasures(drafts, loaded)).toBe(drafts);
  });

  it('убранная мера отброшена, добавленная — с сервера, оставшаяся — из черновика, цель — с сервера', () => {
    const drafts = [exercise('Присед', [savedSet('s1', '12', '90', { status: 'done' })])];

    expect(alignDraftMeasures(drafts, timedSession)).toEqual([
      exercise(
        'Присед',
        [
          savedSet('s1', '', '', {
            values: { reps: '12', time: '1:00' },
            status: 'done',
            target: timedServerSet.target
          })
        ],
        [reps, time]
      )
    ]);
  });

  it('новый подход получает добавленную меру пустой', () => {
    const drafts = [exercise('Присед', [newSet('n1', '6', '70')])];

    expect(alignDraftMeasures(drafts, timedSession)[0]?.sets[0]?.values).toEqual({ reps: '6', time: '' });
  });

  it('стёртое значение оставшейся меры не подменяется значением сервера', () => {
    const drafts = [exercise('Присед', [savedSet('s1', '', '80.5')])];

    expect(alignDraftMeasures(drafts, timedSession)[0]?.sets[0]?.values).toEqual({ reps: '', time: '1:00' });
  });

  it('введённое время не приводится к «м:сс»: текст не меняется во время ввода', () => {
    const drafts = [
      exercise('Присед', [timedSet({ reps: '8', time: '90' }, { target: timedServerSet.target })], [reps, time])
    ];

    expect(alignDraftMeasures(drafts, timedSession)).toBe(drafts);
  });

  it('переставленные меры меняют порядок в теле', () => {
    const reordered = session([
      { name: 'Присед', sets: [{ ...sessionSet('s1', 8, 80.5), values: [] }], measures: [reps, weight] }
    ]);
    const aligned = alignDraftMeasures([exercise('Присед', [savedSet('s1', '12', '90')])], reordered);

    expect(aligned[0]?.measures).toEqual([reps, weight]);
    expect(buildAutosavePayload(aligned, toConfirmedSets(reordered)).payload.exercises[0]?.sets[0]?.values).toEqual([
      { measureId: 'reps', value: 12 },
      { measureId: 'weight', value: 90 }
    ]);
  });

  it('своя мера приходит со значением сервера', () => {
    const custom = session([
      {
        name: 'Махи',
        sets: [{ ...sessionSet('s1', 8, 10), values: [{ measure: amplitude, value: 40.5 }] }],
        measures: [amplitude]
      }
    ]);

    expect(alignDraftMeasures([exercise('Махи', [savedSet('s1', '8', '10')])], custom)[0]?.sets[0]?.values).toEqual({
      'custom-1': '40.5'
    });
  });

  it('упражнение вне тренировки сервера берёт меры справочника, без справочника — свои', () => {
    const drafts = [exercise('Вис', [newSet('n1', '6', '70')])];

    const aligned = alignDraftMeasures(drafts, timedSession, new Map([['Вис-id', [reps, time]]]));
    expect(aligned[0]?.measures).toEqual([reps, time]);
    expect(aligned[0]?.sets[0]?.values).toEqual({ reps: '6', time: '' });
    expect(alignDraftMeasures(drafts, timedSession)).toBe(drafts);
  });

  it('меры тренировки сервера важнее справочника', () => {
    const drafts = [exercise('Присед', [savedSet('s1', '12', '90')])];

    expect(alignDraftMeasures(drafts, timedSession, new Map([['Присед-id', defaultMeasures]]))[0]?.measures).toEqual([
      reps,
      time
    ]);
  });

  it('повтор упражнения: каждый подход берёт значение своего id', () => {
    const repeated = session([
      { name: 'Присед', sets: [timedServerSet], measures: [reps, time] },
      {
        name: 'Присед',
        sets: [{ ...timedServerSet, id: 's2', values: [{ measure: time, value: 90 }] }],
        measures: [reps, time]
      }
    ]);
    const drafts = [exercise('Присед', [savedSet('s2', '5', '50')]), exercise('Присед', [savedSet('s1', '12', '90')])];

    expect(alignDraftMeasures(drafts, repeated).map(draft => draft.sets[0]?.values)).toEqual([
      { reps: '5', time: '1:30' },
      { reps: '12', time: '1:00' }
    ]);
  });
});

describe('alignConfirmedMeasures', () => {
  it('оставшиеся меры сохраняют подтверждённое значение, добавленные приходят с сервера', () => {
    const confirmed = session([
      { name: 'Присед', sets: [sessionSet('s1', 12, 90)] },
      { name: 'Жим', sets: [sessionSet('s2', 5, 40)] }
    ]);
    const fresh = session([
      {
        name: 'Присед',
        sets: [
          {
            ...sessionSet('s1', 8, 80.5),
            values: [
              { measure: reps, value: 8 },
              { measure: time, value: 60 }
            ]
          }
        ],
        measures: [reps, time]
      }
    ]);

    const aligned = alignConfirmedMeasures(confirmed, fresh);

    expect(aligned.exercises[0]).toMatchObject({
      measures: [reps, time],
      sets: [
        {
          id: 's1',
          values: [
            { measure: reps, value: 12 },
            { measure: time, value: 60 }
          ]
        }
      ]
    });
    expect(aligned.exercises[1]).toEqual(confirmed.exercises[1]);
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
  const hint = 'Повторы — целое число больше 0';
  const firstInvalid = { exercisePosition: 0, setPosition: 0, exerciseName: 'Присед', hint };
  const rejected: SaveError = { reason: 'rejected', message: 'Некорректный подход. Перезагрузите', reloadable: true };

  it('без изменений — «Сохранено»', () => {
    expect(describeSaveStatus({ pending: false })).toEqual({ kind: 'saved', text: 'Сохранено' });
  });

  it('есть неподтверждённое — «Сохраняется…»', () => {
    expect(describeSaveStatus({ pending: true })).toEqual({ kind: 'saving', text: 'Сохраняется…' });
  });

  it('некорректный подход — упражнение, номер подхода и подсказка', () => {
    expect(describeSaveStatus({ pending: true, firstInvalid })).toEqual({
      kind: 'unsaved',
      text: 'Не сохранено: «Присед», подход 1: Повторы — целое число больше 0'
    });
    expect(
      describeSaveStatus({
        pending: false,
        firstInvalid: { ...firstInvalid, setPosition: 2, hint: 'Время — больше 0:00' }
      })
    ).toEqual({ kind: 'unsaved', text: 'Не сохранено: «Присед», подход 3: Время — больше 0:00' });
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
