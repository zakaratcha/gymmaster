import { describe, expect, it } from 'vitest';

import { defaultMeasures } from '../exercises/exerciseMeasures.models.ts';
import type { PlannedExercise, PlannedWorkout } from '../plans/plans.models.ts';
import { weightRepsInput, weightRepsValues } from '../setValues/setValues.fixtures.ts';
import {
  COMPLETION_SUMMARY_UNITS,
  type CompletionSummaryInput,
  type CompletionSummarySet,
  type CompletionSummaryUnit
} from './completionSummary.models.ts';
import { buildCompletionSummary } from './completionSummary.utils.ts';
import type { WorkoutSessionSetStatus } from './workoutSessions.models.ts';

const startedAt = '2026-05-07T10:00:00.000Z';
const startedAtMs = Date.parse(startedAt);

const elephant: CompletionSummaryUnit = { massKg: 5000, one: 'слон', few: 'слона', many: 'слонов', genitive: 'слона' };
const whale: CompletionSummaryUnit = { massKg: 100_000, one: 'кит', few: 'кита', many: 'китов', genitive: 'кита' };
const cat: CompletionSummaryUnit = { massKg: 4.5, one: 'кот', few: 'кота', many: 'котов', genitive: 'кота' };
const hatch: CompletionSummaryUnit = {
  massKg: 60,
  one: 'чугунный люк',
  few: 'чугунных люка',
  many: 'чугунных люков',
  genitive: 'чугунного люка'
};
const cementBag: CompletionSummaryUnit = {
  massKg: 50,
  one: 'мешок цемента',
  few: 'мешка цемента',
  many: 'мешков цемента',
  genitive: 'мешка цемента'
};

function sets(count: number, reps = 1, weightKg = 1, status: WorkoutSessionSetStatus = 'done'): CompletionSummarySet[] {
  return Array.from({ length: count }, () => ({ values: weightRepsInput(reps, weightKg), status }));
}

function done(reps: number, weightKg: number): CompletionSummarySet {
  return { values: weightRepsInput(reps, weightKg), status: 'done' };
}

function plannedExercise(exerciseId: string, exerciseName: string, setCount: number): PlannedExercise {
  return {
    exerciseId,
    exerciseName,
    measures: defaultMeasures,
    sets: Array.from({ length: setCount }, () => ({ values: weightRepsValues(1, 1) }))
  };
}

function createPlan(exercises: PlannedWorkout['exercises']): PlannedWorkout {
  return { id: 'plan-1', clientId: 'client-1', plannedDate: '2099-12-31', splitTag: 'ноги', exercises };
}

function build(overrides: Partial<CompletionSummaryInput> = {}): ReturnType<typeof buildCompletionSummary> {
  return buildCompletionSummary({
    startedAt,
    now: startedAtMs,
    plan: null,
    exercises: [],
    unmarkedExerciseNames: [],
    units: [elephant],
    random: 0,
    ...overrides
  });
}

function planCompletion(plan: PlannedWorkout | null, exercises: CompletionSummaryInput['exercises']): string {
  return build({ plan, exercises }).planCompletion;
}

function phraseFor(volumeKg: number, units: readonly CompletionSummaryUnit[] = [elephant], random = 0) {
  return build({ exercises: [{ exerciseId: 'squat', sets: [done(1, volumeKg)] }], units, random }).phrase;
}

describe('buildCompletionSummary: выполнение плана', () => {
  const squatPlan = createPlan([plannedExercise('squat', 'Присед', 2)]);

  it('без плана — «нет плана»', () => {
    expect(planCompletion(null, [{ exerciseId: 'squat', sets: sets(2) }])).toBe('нет плана');
  });

  it('план без подходов — «нет плана»', () => {
    expect(planCompletion(createPlan([]), [])).toBe('нет плана');
    expect(
      planCompletion(createPlan([plannedExercise('squat', 'Присед', 0)]), [{ exerciseId: 'squat', sets: sets(1) }])
    ).toBe('нет плана');
  });

  it('все подходы плана — 100%', () => {
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: sets(2) }])).toBe('100%');
  });

  it('удалённый подход уменьшает процент', () => {
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: sets(1) }])).toBe('50%');
    expect(planCompletion(squatPlan, [])).toBe('0%');
  });

  it('подходы сверх плана процент не увеличивают', () => {
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: sets(5) }])).toBe('100%');
  });

  it('упражнение вне плана процент не увеличивает', () => {
    expect(
      planCompletion(squatPlan, [
        { exerciseId: 'squat', sets: sets(1) },
        { exerciseId: 'bench', sets: sets(3) }
      ])
    ).toBe('50%');
  });

  it('повтор exerciseId в плане и факте суммируется по упражнению', () => {
    const repeatedPlan = createPlan([
      plannedExercise('squat', 'Присед', 1),
      plannedExercise('bench', 'Жим', 2),
      plannedExercise('squat', 'Присед', 1)
    ]);

    expect(planCompletion(repeatedPlan, [{ exerciseId: 'squat', sets: sets(1) }])).toBe('25%');
    expect(
      planCompletion(repeatedPlan, [
        { exerciseId: 'squat', sets: sets(1) },
        { exerciseId: 'squat', sets: sets(3) }
      ])
    ).toBe('50%');
  });

  it('пропущенные и неотмеченные подходы процент не увеличивают', () => {
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: [...sets(1), ...sets(1, 1, 1, 'skipped')] }])).toBe(
      '50%'
    );
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: [...sets(1), ...sets(1, 1, 1, 'pending')] }])).toBe(
      '50%'
    );
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: sets(2, 1, 1, 'pending') }])).toBe('0%');
  });

  it('выполненные подходы сверх плана ограничены числом подходов плана при пропущенных', () => {
    expect(planCompletion(squatPlan, [{ exerciseId: 'squat', sets: [...sets(2, 1, 1, 'skipped'), ...sets(3)] }])).toBe(
      '100%'
    );
  });

  it('округляет процент до целого', () => {
    const threeSetPlan = createPlan([plannedExercise('squat', 'Присед', 3)]);

    expect(planCompletion(threeSetPlan, [{ exerciseId: 'squat', sets: sets(1) }])).toBe('33%');
    expect(planCompletion(threeSetPlan, [{ exerciseId: 'squat', sets: sets(2) }])).toBe('67%');
  });
});

describe('buildCompletionSummary: объём', () => {
  it('складывает повторы × кг по всем подходам и упражнениям', () => {
    expect(
      build({
        exercises: [
          {
            exerciseId: 'squat',
            sets: [done(8, 80.5), done(10, 82.5)]
          },
          { exerciseId: 'bench', sets: [done(2, 0.25)] }
        ]
      }).volume
    ).toBe('1469.5 кг');
  });

  it('считает только выполненные подходы', () => {
    expect(
      build({
        exercises: [
          {
            exerciseId: 'squat',
            sets: [
              done(8, 80.5),
              { values: weightRepsInput(10, 82.5), status: 'pending' },
              { values: weightRepsInput(6, 90), status: 'skipped' }
            ]
          }
        ]
      }).volume
    ).toBe('644 кг');
  });

  it('подход без веса или повторов входит в процент плана, а в объём — нет', () => {
    const summary = build({
      plan: createPlan([
        plannedExercise('squat', 'Присед', 1),
        plannedExercise('pushups', 'Отжимания', 1),
        plannedExercise('plank', 'Планка', 1)
      ]),
      exercises: [
        { exerciseId: 'squat', sets: [done(8, 80.5)] },
        { exerciseId: 'pushups', sets: [{ values: [{ measureId: 'reps', value: 15 }], status: 'done' }] },
        { exerciseId: 'plank', sets: [{ values: [{ measureId: 'time', value: 60 }], status: 'done' }] }
      ]
    });

    expect(summary.planCompletion).toBe('100%');
    expect(summary.volume).toBe('644 кг');
  });

  it('только упражнения без веса или повторов — «0 кг» и без фразы', () => {
    const summary = build({
      plan: createPlan([plannedExercise('pushups', 'Отжимания', 1), plannedExercise('plank', 'Планка', 1)]),
      exercises: [
        { exerciseId: 'pushups', sets: [{ values: [{ measureId: 'reps', value: 15 }], status: 'done' }] },
        { exerciseId: 'plank', sets: [{ values: [{ measureId: 'time', value: 60 }], status: 'done' }] }
      ]
    });

    expect(summary.planCompletion).toBe('100%');
    expect(summary.volume).toBe('0 кг');
    expect(summary.phrase).toBeUndefined();
  });

  it('без выполненных подходов — «0 кг» и без фразы', () => {
    const summary = build({ exercises: [{ exerciseId: 'squat', sets: sets(2, 8, 80, 'pending') }] });

    expect(summary.volume).toBe('0 кг');
    expect(summary.phrase).toBeUndefined();
  });

  it('без подходов — «0 кг»', () => {
    expect(build().volume).toBe('0 кг');
  });
});

describe('buildCompletionSummary: неотмеченные подходы', () => {
  it('без неотмеченных подходов сообщения нет', () => {
    expect(build().unmarked).toBeUndefined();
    expect(
      build({
        exercises: [{ exerciseId: 'squat', sets: [...sets(1), ...sets(1, 1, 1, 'skipped')] }]
      }).unmarked
    ).toBeUndefined();
  });

  it('считает неотмеченные подходы по всем упражнениям', () => {
    expect(
      build({
        exercises: [
          { exerciseId: 'squat', sets: [...sets(1), ...sets(1, 1, 1, 'pending')] },
          { exerciseId: 'bench', sets: sets(1, 1, 1, 'pending') }
        ]
      }).unmarked?.text
    ).toBe('Не отмечено подходов: 2 — после завершения они не войдут в факт');
  });

  it.each([
    ['ни одного названия', [], 'Упражнения останутся в тренировке при любом выборе'],
    [
      'одно название',
      ['Жим'],
      'Жим — ни одного выполненного подхода. Удалить это упражнение из тренировки или оставить пустым?'
    ],
    [
      'несколько названий — в порядке тренировки',
      ['Тяга', 'Жим'],
      'Тяга, Жим — ни одного выполненного подхода. Удалить эти упражнения из тренировки или оставить пустыми?'
    ],
    [
      'повторяющееся название — один раз и в единственном числе',
      ['Жим', 'Жим'],
      'Жим — ни одного выполненного подхода. Удалить это упражнение из тренировки или оставить пустым?'
    ],
    [
      'повтор среди нескольких названий',
      ['Жим', 'Тяга', 'Жим'],
      'Жим, Тяга — ни одного выполненного подхода. Удалить эти упражнения из тренировки или оставить пустыми?'
    ]
  ])('пояснение к выбору: %s', (_name, unmarkedExerciseNames, expected) => {
    expect(
      build({
        exercises: [{ exerciseId: 'bench', sets: sets(1, 1, 1, 'pending') }],
        unmarkedExerciseNames
      }).unmarked?.hint
    ).toBe(expected);
  });
});

describe('buildCompletionSummary: длительность', () => {
  it.each([
    [0, '00:00'],
    [307, '05:07'],
    [3599, '59:59'],
    [3600, '1 ч 00 мин'],
    [7500, '2 ч 05 мин']
  ])('%i с — %s', (seconds, expected) => {
    expect(build({ now: startedAtMs + seconds * 1000 }).duration).toBe(expected);
  });

  it('отбрасывает доли секунды', () => {
    expect(build({ now: startedAtMs + 59_999 }).duration).toBe('00:59');
  });

  it('отрицательная длительность — «00:00»', () => {
    expect(build({ now: startedAtMs - 90_000 }).duration).toBe('00:00');
  });
});

describe('buildCompletionSummary: шуточная фраза', () => {
  it('при нулевом объёме фразы нет', () => {
    expect(build().phrase).toBeUndefined();
    expect(phraseFor(0)).toBeUndefined();
  });

  it('при дробном N единица в родительном падеже единственного числа', () => {
    expect(phraseFor(4000)).toBe('Это как 0,8 слона');
    expect(phraseFor(12_500)).toBe('Это как 2,5 слона');
    expect(phraseFor(30, [hatch])).toBe('Это как 0,5 чугунного люка');
    expect(phraseFor(150, [hatch])).toBe('Это как 2,5 чугунного люка');
  });

  it('при целом N единица с прилагательным согласуется с числом', () => {
    expect(phraseFor(60, [hatch])).toBe('Это как 1 чугунный люк');
    expect(phraseFor(120, [hatch])).toBe('Это как 2 чугунных люка');
    expect(phraseFor(300, [hatch])).toBe('Это как 5 чугунных люков');
  });

  it.each([
    [5000, 'Это как 1 слон'],
    [10_000, 'Это как 2 слона'],
    [25_000, 'Это как 5 слонов'],
    [105_000, 'Это как 21 слон']
  ])('при целом N %i кг — «%s»', (volumeKg, expected) => {
    expect(phraseFor(volumeKg)).toBe(expected);
  });

  it('N с нулевой дробной частью показывается целым', () => {
    expect(phraseFor(5010)).toBe('Это как 1 слон');
  });

  it('выбирает единицу по random', () => {
    const units = [elephant, cat];

    expect(phraseFor(9000, units, 0)).toBe('Это как 1,8 слона');
    expect(phraseFor(9000, units, 0.999)).toBe('Это как 2000 котов');
  });

  it('выбирает только среди единиц с N ≥ 0,1', () => {
    expect(phraseFor(100, [whale, elephant, cat], 0)).toBe('Это как 22,2 кота');
    expect(phraseFor(500, [elephant, cat], 0)).toBe('Это как 0,1 слона');
  });

  it('без подходящих единиц фразы нет', () => {
    expect(phraseFor(200, [whale, elephant], 0)).toBeUndefined();
    expect(phraseFor(200, [whale, elephant], 0.999)).toBeUndefined();
  });

  it('фраза появляется, когда N после округления не меньше 0,1', () => {
    expect(phraseFor(2.4, [cementBag])).toBeUndefined();
    expect(phraseFor(2.5, [cementBag])).toBe('Это как 0,1 мешка цемента');
  });

  it('без единиц фразы нет', () => {
    expect(phraseFor(200, [])).toBeUndefined();
  });
});

const REMOVED_UNIT_NAMES = [
  'контейнер',
  'морж',
  'акула',
  'крокодил',
  'медведь',
  'сейф',
  'тигр',
  'мотоцикл',
  'лев',
  'олень',
  'горилла',
  'дельфин',
  'кабан',
  'страус',
  'тюлень',
  'панда',
  'шкаф',
  'баран',
  'пингвин',
  'собака',
  'чемодан',
  'гиря',
  'телевизор',
  'велосипед',
  'микроволновка',
  'арбуз',
  'пылесос',
  'тыква',
  'кот',
  'кирпич',
  'ноутбук',
  'ананас',
  'батон',
  'яблоко',
  'яйцо'
];

/** Добавленные единицы: название, масса, фразы при N = 1, 2, 5 и 0,5. */
const ADDED_UNITS: readonly (readonly [string, number, readonly [string, string, string, string]])[] = [
  ['паровоз', 90_000, ['1 паровоз', '2 паровоза', '5 паровозов', '0,5 паровоза']],
  ['кашалот', 40_000, ['1 кашалот', '2 кашалота', '5 кашалотов', '0,5 кашалота']],
  ['Царь-пушка', 39_300, ['1 Царь-пушка', '2 Царь-пушки', '5 Царь-пушек', '0,5 Царь-пушки']],
  ['бронтозавр', 20_000, ['1 бронтозавр', '2 бронтозавра', '5 бронтозавров', '0,5 бронтозавра']],
  ['бульдозер', 17_000, ['1 бульдозер', '2 бульдозера', '5 бульдозеров', '0,5 бульдозера']],
  ['троллейбус', 10_000, ['1 троллейбус', '2 троллейбуса', '5 троллейбусов', '0,5 троллейбуса']],
  ['КАМАЗ', 9000, ['1 КАМАЗ', '2 КАМАЗа', '5 КАМАЗов', '0,5 КАМАЗа']],
  ['трицератопс', 9000, ['1 трицератопс', '2 трицератопса', '5 трицератопсов', '0,5 трицератопса']],
  ['вертолёт', 7000, ['1 вертолёт', '2 вертолёта', '5 вертолётов', '0,5 вертолёта']],
  ['яхта', 5000, ['1 яхта', '2 яхты', '5 яхт', '0,5 яхты']],
  ['«Газель»', 2000, ['1 «Газель»', '2 «Газели»', '5 «Газелей»', '0,5 «Газели»']],
  ['буйвол', 700, ['1 буйвол', '2 буйвола', '5 буйволов', '0,5 буйвола']],
  ['«Запорожец»', 650, ['1 «Запорожец»', '2 «Запорожца»', '5 «Запорожцев»', '0,5 «Запорожца»']],
  ['як', 500, ['1 як', '2 яка', '5 яков', '0,5 яка']],
  ['банкомат', 500, ['1 банкомат', '2 банкомата', '5 банкоматов', '0,5 банкомата']],
  ['бильярдный стол', 400, ['1 бильярдный стол', '2 бильярдных стола', '5 бильярдных столов', '0,5 бильярдного стола']],
  ['квадроцикл', 300, ['1 квадроцикл', '2 квадроцикла', '5 квадроциклов', '0,5 квадроцикла']],
  ['пианино', 250, ['1 пианино', '2 пианино', '5 пианино', '0,5 пианино']],
  ['сумоист', 150, ['1 сумоист', '2 сумоиста', '5 сумоистов', '0,5 сумоиста']],
  ['чугунная ванна', 120, ['1 чугунная ванна', '2 чугунные ванны', '5 чугунных ванн', '0,5 чугунной ванны']],
  ['наковальня', 100, ['1 наковальня', '2 наковальни', '5 наковален', '0,5 наковальни']],
  ['чугунный люк', 60, ['1 чугунный люк', '2 чугунных люка', '5 чугунных люков', '0,5 чугунного люка']],
  ['мешок картошки', 50, ['1 мешок картошки', '2 мешка картошки', '5 мешков картошки', '0,5 мешка картошки']]
];

const PHRASE_COUNTS = [1, 2, 5, 0.5];

describe('COMPLETION_SUMMARY_UNITS', () => {
  it('содержит не меньше 50 единиц', () => {
    expect(COMPLETION_SUMMARY_UNITS.length).toBeGreaterThanOrEqual(50);
  });

  it('у каждой единицы положительная масса и четыре непустые формы', () => {
    for (const unit of COMPLETION_SUMMARY_UNITS) {
      expect(unit.massKg).toBeGreaterThan(0);
      expect(unit.one.trim()).not.toBe('');
      expect(unit.few.trim()).not.toBe('');
      expect(unit.many.trim()).not.toBe('');
      expect(unit.genitive.trim()).not.toBe('');
    }
  });

  it('самая лёгкая единица весит 50 кг', () => {
    expect(Math.min(...COMPLETION_SUMMARY_UNITS.map(unit => unit.massKg))).toBe(50);
  });

  it('убранных единиц нет', () => {
    const names = COMPLETION_SUMMARY_UNITS.map(unit => unit.one);
    for (const name of REMOVED_UNIT_NAMES) {
      expect(names).not.toContain(name);
    }
  });

  it.each(ADDED_UNITS)('%s — %i кг, фразы при N = 1, 2, 5 и 0,5', (name, massKg, phrases) => {
    const unit = COMPLETION_SUMMARY_UNITS.find(item => item.one === name);

    expect(unit?.massKg).toBe(massKg);
    expect(PHRASE_COUNTS.map(count => phraseFor(massKg * count, unit === undefined ? [] : [unit]))).toEqual(
      phrases.map(phrase => `Это как ${phrase}`)
    );
  });

  it('названия единиц уникальны', () => {
    const names = COMPLETION_SUMMARY_UNITS.map(unit => unit.one);
    expect(new Set(names).size).toBe(names.length);
  });
});
