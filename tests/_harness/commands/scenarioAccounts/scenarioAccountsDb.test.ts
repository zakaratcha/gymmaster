import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { INestApplicationContext } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { DatabaseService } from '../../../../src/server/db/database.service';

const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-scenario-accounts-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

function sorted(values: readonly string[]): readonly string[] {
  const copy = [...values];
  copy.sort((a, b) => a.localeCompare(b));
  return copy;
}

const BOUNDARY = new Date('2026-12-01T12:00:00.000Z');
const OLD = '2026-12-01T11:00:00.000Z';
const FRESH = '2026-12-01T12:30:00.000Z';

/** Строки одной таблицы, отсортированные по id. */
type TableRows = readonly Readonly<Record<string, unknown>>[];

type DbApi = {
  readonly dataTableNames: readonly string[];
  /** Email dev-учёток из `DEV_TRAINER_EMAILS`. */
  readonly devTrainerEmails: readonly string[];
  migrate(): void;
  /** Контекст обвязки: создаётся после миграций. */
  createContext(): Promise<INestApplicationContext>;
  /** `DatabaseService` из контекста. */
  databaseOf(context: INestApplicationContext): DatabaseService;
  clear(): void;
  seedAccount(email: string, createdAt: string): string;
  trainerIds(): readonly string[];
  tableCounts(): Readonly<Record<string, number>>;
  trainerRows(trainerId: string): Readonly<Record<string, TableRows>>;
  module: typeof import('./scenarioAccountsDb');
};

/** Чья тренировка и что в ней записано: упражнение с весом и своей мерой. */
type WorkoutOwner = {
  readonly trainerId: string;
  readonly clientId: string;
  readonly exerciseId: string;
  readonly customMeasureId: string;
};

async function loadDbApi(): Promise<DbApi> {
  const { asc, count, eq, getTableName } = await import('drizzle-orm');
  const { migrate } = await import('../../../../src/server/db/migrate');
  const { getDb } = await import('../../../../src/server/db/client');
  const schema = await import('../../../../src/server/db/schema');
  const module = await import('./scenarioAccountsDb');
  const { DEV_TRAINER_EMAILS } = await import('../../../../src/server/db/devTrainers');
  const { DatabaseService } = await import('../../../../src/server/db/database.service');
  const { createTrainersContext } = await import('../../../../src/server/trainers/trainers.context');
  const {
    clients,
    clientSplitTags,
    customMeasures,
    exerciseMeasures,
    exercises,
    exerciseTags,
    plannedExercises,
    plannedSets,
    plannedSetValues,
    plannedWorkouts,
    sessionExercises,
    sessions,
    sessionSets,
    sessionSetValues,
    trainers,
    workoutSessions
  } = schema;
  const dataTables = [
    clients,
    clientSplitTags,
    customMeasures,
    exerciseMeasures,
    exercises,
    exerciseTags,
    plannedExercises,
    plannedSets,
    plannedSetValues,
    plannedWorkouts,
    sessionExercises,
    sessionSets,
    sessionSetValues,
    sessions,
    workoutSessions
  ] as const;
  const allTables = [trainers, ...dataTables] as const;

  function seedWorkout(
    { trainerId, clientId, exerciseId, customMeasureId }: WorkoutOwner,
    at: string,
    active: boolean
  ): void {
    const db = getDb();
    const sessionId = randomUUID();
    db.insert(workoutSessions)
      .values({
        id: sessionId,
        trainerId,
        clientId,
        splitTag: 'Верх',
        status: active ? 'in_progress' : 'completed',
        startedAt: at,
        completedAt: active ? null : at,
        createdAt: at,
        updatedAt: at
      })
      .run();
    const sessionExerciseId = randomUUID();
    db.insert(sessionExercises)
      .values({
        id: sessionExerciseId,
        trainerId,
        workoutSessionId: sessionId,
        exerciseId,
        position: 0,
        createdAt: at,
        updatedAt: at
      })
      .run();
    const sessionSetId = randomUUID();
    db.insert(sessionSets)
      .values({ id: sessionSetId, trainerId, sessionExerciseId, position: 0, createdAt: at, updatedAt: at })
      .run();
    db.insert(sessionSetValues)
      .values([
        { id: randomUUID(), trainerId, sessionSetId, position: 0, readyMeasure: 'weight', value: 50 },
        { id: randomUUID(), trainerId, sessionSetId, position: 1, customMeasureId, value: 45.5 }
      ])
      .run();
  }

  return {
    dataTableNames: sorted(dataTables.map(table => getTableName(table))),
    devTrainerEmails: DEV_TRAINER_EMAILS,
    migrate: () => migrate(new DatabaseService()),
    createContext: createTrainersContext,
    databaseOf: context => context.get(DatabaseService),
    module,
    clear() {
      getDb().delete(trainers).run();
    },
    seedAccount(email, createdAt) {
      const db = getDb();
      const trainerId = randomUUID();
      const at = createdAt;
      db.insert(trainers)
        .values({ id: trainerId, email, password: 'hash', status: 'active', admin: 0, createdAt: at, updatedAt: at })
        .run();
      db.insert(sessions)
        .values({ id: randomUUID(), trainerId, expiresAt: '2099-01-01T00:00:00.000Z', createdAt: at })
        .run();
      const clientId = randomUUID();
      db.insert(clients).values({ id: clientId, trainerId, name: 'Клиент', createdAt: at, updatedAt: at }).run();
      db.insert(clientSplitTags)
        .values({ id: randomUUID(), trainerId, clientId, tag: 'Верх', tagKey: 'верх', createdAt: at })
        .run();
      const exerciseId = randomUUID();
      db.insert(exercises).values({ id: exerciseId, trainerId, name: 'Жим', createdAt: at, updatedAt: at }).run();
      db.insert(exerciseTags)
        .values({
          id: randomUUID(),
          trainerId,
          exerciseId,
          kind: 'custom',
          tag: 'Резинка',
          tagKey: 'резинка',
          createdAt: at
        })
        .run();
      const customMeasureId = randomUUID();
      db.insert(customMeasures)
        .values({
          id: customMeasureId,
          trainerId,
          name: 'Амплитуда',
          nameKey: 'амплитуда',
          unit: 'см',
          kind: 'decimal',
          createdAt: at
        })
        .run();
      db.insert(exerciseMeasures)
        .values([
          { id: randomUUID(), trainerId, exerciseId, position: 0, readyMeasure: 'weight', createdAt: at },
          { id: randomUUID(), trainerId, exerciseId, position: 1, customMeasureId, createdAt: at }
        ])
        .run();
      const plannedWorkoutId = randomUUID();
      db.insert(plannedWorkouts)
        .values({
          id: plannedWorkoutId,
          trainerId,
          clientId,
          plannedDate: '2026-12-02',
          splitTag: 'Верх',
          createdAt: at,
          updatedAt: at
        })
        .run();
      const plannedExerciseId = randomUUID();
      db.insert(plannedExercises)
        .values({
          id: plannedExerciseId,
          trainerId,
          plannedWorkoutId,
          exerciseId,
          position: 0,
          createdAt: at,
          updatedAt: at
        })
        .run();
      const plannedSetId = randomUUID();
      db.insert(plannedSets)
        .values({ id: plannedSetId, trainerId, plannedExerciseId, position: 0, createdAt: at, updatedAt: at })
        .run();
      db.insert(plannedSetValues)
        .values([
          { id: randomUUID(), trainerId, plannedSetId, position: 0, readyMeasure: 'weight', value: 50 },
          { id: randomUUID(), trainerId, plannedSetId, position: 1, customMeasureId, value: 45.5 }
        ])
        .run();
      const owner = { trainerId, clientId, exerciseId, customMeasureId };
      seedWorkout(owner, at, false);
      seedWorkout(owner, at, true);
      return trainerId;
    },
    trainerIds() {
      return getDb()
        .select({ id: trainers.id })
        .from(trainers)
        .all()
        .map(row => row.id);
    },
    tableCounts() {
      const counts: Record<string, number> = {};
      for (const table of allTables) {
        counts[getTableName(table)] = getDb().select({ value: count() }).from(table).get()?.value ?? 0;
      }
      return counts;
    },
    trainerRows(trainerId) {
      const rows: Record<string, TableRows> = {
        trainers: getDb().select().from(trainers).where(eq(trainers.id, trainerId)).all()
      };
      for (const table of dataTables) {
        rows[getTableName(table)] = getDb()
          .select()
          .from(table)
          .where(eq(table.trainerId, trainerId))
          .orderBy(asc(table.id))
          .all();
      }
      return rows;
    }
  };
}

let api: DbApi;
let context: INestApplicationContext | undefined;
let database: DatabaseService;

/** Учётки фикстуры: id по email. */
type Accounts = Readonly<Record<string, string>>;

/** Строки данных одной учётки фикстуры по таблицам: сессия, клиент, сплит-тег, упражнение с тегом и двумя мерами, одна из них своя, план и две тренировки, в каждом подходе — вес и своя мера. */
const ROWS_PER_ACCOUNT = {
  client_split_tags: 1,
  clients: 1,
  custom_measures: 1,
  exercise_measures: 2,
  exercise_tags: 1,
  exercises: 1,
  planned_exercises: 1,
  planned_set_values: 2,
  planned_sets: 1,
  planned_workouts: 1,
  session_exercises: 2,
  session_set_values: 4,
  session_sets: 2,
  sessions: 1,
  workout_sessions: 2
};

function seed(entries: readonly (readonly [string, string])[]): Accounts {
  return Object.fromEntries(entries.map(([email, createdAt]) => [email, api.seedAccount(email, createdAt)]));
}

function id(accounts: Accounts, email: string): string {
  const trainerId = accounts[email];
  if (trainerId === undefined) {
    throw new Error(`Нет учётки ${email} в фикстуре`);
  }
  return trainerId;
}

function expectNoRows(trainerId: string): void {
  const rows = api.trainerRows(trainerId);
  for (const [table, tableRows] of Object.entries(rows)) {
    expect(tableRows, table).toEqual([]);
  }
}

function snapshotRows(accounts: Accounts, emails: readonly string[]): ReadonlyMap<string, unknown> {
  return new Map(emails.map(email => [email, api.trainerRows(id(accounts, email))]));
}

const legacyTrainer = `trainer-${randomUUID()}@local`;
/** Учётки без маркера: dev-учётки, учётка сценария старого шаблона и произвольная `@local`. */
let unmarked: readonly string[] = [];

beforeAll(async () => {
  api = await loadDbApi();
  api.migrate();
  context = await api.createContext();
  database = api.databaseOf(context);
  unmarked = [...api.devTrainerEmails, legacyTrainer, 'x@local'];
});

beforeEach(() => {
  api.clear();
});

afterAll(async () => {
  await context?.close();
  rmSync(dbDir, { recursive: true, force: true });
});

describe('deleteScenarioAccountsByEmail', () => {
  it('удаляет только email из списка с маркером; email из списка без маркера остаётся', () => {
    const accounts = seed([
      ['admin-a@scenario.test', FRESH],
      ['trainer-b@scenario.test', FRESH],
      ...unmarked.map(email => [email, OLD] as const)
    ]);
    const before = snapshotRows(accounts, ['trainer-b@scenario.test', ...unmarked]);

    const deleted = api.module.deleteScenarioAccountsByEmail(database, ['admin-a@scenario.test', ...unmarked]);

    expect(deleted).toBe(1);
    expectNoRows(id(accounts, 'admin-a@scenario.test'));
    expect(snapshotRows(accounts, ['trainer-b@scenario.test', ...unmarked])).toEqual(before);
  });

  it('пустой список ничего не удаляет', () => {
    seed([
      ['admin-a@scenario.test', FRESH],
      ['x@local', OLD]
    ]);
    const before = api.tableCounts();

    expect(api.module.deleteScenarioAccountsByEmail(database, [])).toBe(0);
    expect(api.tableCounts()).toEqual(before);
  });
});

describe('deleteScenarioAccountsCreatedBefore', () => {
  it('удаляет только учётки с маркером старше границы', () => {
    const accounts = seed([
      ['admin-old@scenario.test', OLD],
      ['trainer-old@scenario.test', OLD],
      ['admin-fresh@scenario.test', FRESH],
      ...unmarked.map(email => [email, OLD] as const)
    ]);
    const kept = ['admin-fresh@scenario.test', ...unmarked];
    const before = snapshotRows(accounts, kept);

    const deleted = api.module.deleteScenarioAccountsCreatedBefore(database, BOUNDARY);

    expect(deleted).toBe(2);
    expectNoRows(id(accounts, 'admin-old@scenario.test'));
    expectNoRows(id(accounts, 'trainer-old@scenario.test'));
    expect(snapshotRows(accounts, kept)).toEqual(before);
  });

  it('учётка с маркером, созданная ровно на границе, остаётся', () => {
    const accounts = seed([['admin-edge@scenario.test', BOUNDARY.toISOString()]]);

    expect(api.module.deleteScenarioAccountsCreatedBefore(database, BOUNDARY)).toBe(0);
    expect(api.trainerIds()).toEqual([id(accounts, 'admin-edge@scenario.test')]);
  });
});

describe('deleteAllScenarioAccounts', () => {
  it('удаляет все учётки с маркером независимо от возраста и не трогает учётки без маркера', () => {
    const accounts = seed([
      ['admin-old@scenario.test', OLD],
      ['trainer-fresh@scenario.test', FRESH],
      ...unmarked.map(email => [email, OLD] as const)
    ]);
    const before = snapshotRows(accounts, unmarked);

    const deleted = api.module.deleteAllScenarioAccounts(database);

    expect(deleted).toBe(2);
    expectNoRows(id(accounts, 'admin-old@scenario.test'));
    expectNoRows(id(accounts, 'trainer-fresh@scenario.test'));
    expect(snapshotRows(accounts, unmarked)).toEqual(before);
    expect(sorted(api.trainerIds())).toEqual(sorted(unmarked.map(email => id(accounts, email))));
  });
});

describe('countScenarioAccounts', () => {
  it('возвращает учётки с маркером и строки их данных по таблицам, ничего не меняя', () => {
    seed([
      ['admin-old@scenario.test', OLD],
      ['trainer-fresh@scenario.test', FRESH],
      ...unmarked.map(email => [email, OLD] as const)
    ]);
    const before = api.tableCounts();

    const result = api.module.countScenarioAccounts(database);

    expect(result.accounts).toBe(2);
    expect(sorted(Object.keys(result.rows))).toEqual(api.dataTableNames);
    expect(result.rows).toEqual(
      Object.fromEntries(Object.entries(ROWS_PER_ACCOUNT).map(([table, n]) => [table, n * 2]))
    );
    expect(api.tableCounts()).toEqual(before);
  });

  it('без учёток с маркером возвращает нули', () => {
    seed(unmarked.map(email => [email, OLD] as const));

    const result = api.module.countScenarioAccounts(database);

    expect(result.accounts).toBe(0);
    expect(Object.values(result.rows).every(value => value === 0)).toBe(true);
  });
});
