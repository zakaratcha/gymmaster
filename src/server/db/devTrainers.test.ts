import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-dev-trainers-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

type TrainerSnapshot = {
  readonly id: string;
  readonly email: string;
  readonly password: string;
  readonly status: string;
  readonly admin: number;
};

type DbApi = {
  readonly devTrainerEmails: readonly string[];
  readonly devTrainerPassword: string;
  migrate(): void;
  seedDevTrainers(): Promise<void>;
  findExposedDevTrainerEmails(): Promise<readonly string[]>;
  hashPassword(plain: string): Promise<string>;
  verifyPassword(plain: string, hash: string): Promise<boolean>;
  exerciseSeedNames: readonly string[];
  clearTrainers(): void;
  insertTrainer(email: string, passwordHash: string): void;
  trainers(): readonly TrainerSnapshot[];
  trainer(email: string): TrainerSnapshot | undefined;
  exerciseNames(trainerId: string): readonly string[];
  setStatus(email: string, status: 'active' | 'blocked'): void;
  setPassword(email: string, passwordHash: string): void;
};

async function loadDbApi(): Promise<DbApi> {
  const { eq } = await import('drizzle-orm');
  const { migrate } = await import('./migrate.ts');
  const { DatabaseService } = await import('./database.service.ts');
  const { getDb } = await import('./client.ts');
  const { exercises, sessions, trainers } = await import('./schema.ts');
  const { hashPassword, verifyPassword } = await import('../auth/password.ts');
  const { exerciseSeedNames } = await import('../../services/exercises/exerciseSeed.models.ts');
  const { DEV_TRAINER_EMAILS, DEV_TRAINER_PASSWORD, findExposedDevTrainerEmails, seedDevTrainers } =
    await import('./devTrainers.ts');

  const readTrainers = (): readonly TrainerSnapshot[] =>
    getDb()
      .select()
      .from(trainers)
      .all()
      .map(({ id, email, password, status, admin }) => ({ id, email, password, status, admin }));

  return {
    devTrainerEmails: DEV_TRAINER_EMAILS,
    devTrainerPassword: DEV_TRAINER_PASSWORD,
    migrate: () => migrate(new DatabaseService()),
    seedDevTrainers: () => seedDevTrainers(new DatabaseService()),
    findExposedDevTrainerEmails: () => findExposedDevTrainerEmails(new DatabaseService()),
    hashPassword,
    verifyPassword,
    exerciseSeedNames,
    clearTrainers() {
      getDb().delete(exercises).run();
      getDb().delete(sessions).run();
      getDb().delete(trainers).run();
    },
    insertTrainer(email, passwordHash) {
      const now = new Date().toISOString();
      getDb()
        .insert(trainers)
        .values({
          id: randomUUID(),
          email,
          password: passwordHash,
          status: 'active',
          admin: 0,
          createdAt: now,
          updatedAt: now
        })
        .run();
    },
    trainers: readTrainers,
    trainer(email) {
      return readTrainers().find(row => row.email === email);
    },
    exerciseNames(trainerId) {
      return getDb()
        .select()
        .from(exercises)
        .where(eq(exercises.trainerId, trainerId))
        .all()
        .map(row => row.name);
    },
    setStatus(email, status) {
      getDb().update(trainers).set({ status }).where(eq(trainers.email, email)).run();
    },
    setPassword(email, passwordHash) {
      getDb().update(trainers).set({ password: passwordHash }).where(eq(trainers.email, email)).run();
    }
  };
}

let api: DbApi;

function expectSeedExercises(names: readonly string[]): void {
  expect(names).toHaveLength(api.exerciseSeedNames.length);
  expect(names).toEqual(expect.arrayContaining([...api.exerciseSeedNames]));
}

beforeAll(async () => {
  api = await loadDbApi();
  api.migrate();
});

beforeEach(() => {
  api.clearTrainers();
});

afterAll(() => {
  rmSync(dbDir, { recursive: true, force: true });
});

describe('migrate', () => {
  it('не создаёт учёток', () => {
    api.migrate();

    expect(api.trainers()).toEqual([]);
  });
});

describe('seedDevTrainers', () => {
  it('на пустой БД создаёт обе учётки с ролями, паролем changeme и стартовым справочником', async () => {
    await api.seedDevTrainers();

    expect(api.trainers().map(({ email, status, admin }) => ({ email, status, admin }))).toEqual(
      expect.arrayContaining([
        { email: 'first-admin@local', status: 'active', admin: 1 },
        { email: 'second-trainer@local', status: 'active', admin: 0 }
      ])
    );
    expect(api.trainers()).toHaveLength(2);
    for (const row of api.trainers()) {
      expect(await api.verifyPassword('changeme', row.password)).toBe(true);
      expectSeedExercises(api.exerciseNames(row.id));
    }
  });

  it('повторный вызов не меняет хеш пароля и роль существующих учёток', async () => {
    await api.seedDevTrainers();
    const before = api.trainers();
    const firstAdmin = api.trainer('first-admin@local');
    expect(firstAdmin).toBeDefined();
    const otherHash = await api.hashPassword('another-secret');
    api.setPassword('first-admin@local', otherHash);

    await api.seedDevTrainers();

    expect(api.trainer('first-admin@local')).toEqual({ ...firstAdmin, password: otherHash });
    expect(api.trainer('second-trainer@local')).toEqual(before.find(row => row.email === 'second-trainer@local'));
    expect(api.trainers()).toHaveLength(2);
    expect(api.exerciseNames(firstAdmin?.id ?? '')).toHaveLength(api.exerciseSeedNames.length);
  });

  it('при одной существующей учётке создаёт только вторую', async () => {
    const existingHash = await api.hashPassword('own-secret');
    api.insertTrainer('first-admin@local', existingHash);

    await api.seedDevTrainers();

    expect(api.trainer('first-admin@local')).toMatchObject({ password: existingHash, admin: 0 });
    const secondTrainer = api.trainer('second-trainer@local');
    expect(secondTrainer).toMatchObject({ status: 'active', admin: 0 });
    expect(await api.verifyPassword('changeme', secondTrainer?.password ?? '')).toBe(true);
    expect(api.exerciseNames(secondTrainer?.id ?? '')).toHaveLength(api.exerciseSeedNames.length);
  });
});

describe('findExposedDevTrainerEmails', () => {
  it('на пустой БД пусто', async () => {
    expect(await api.findExposedDevTrainerEmails()).toEqual([]);
  });

  it('возвращает обе активные учётки с changeme в порядке DEV_TRAINER_EMAILS', async () => {
    const hash = await api.hashPassword(api.devTrainerPassword);
    api.insertTrainer('second-trainer@local', hash);
    api.insertTrainer('first-admin@local', hash);

    expect(api.devTrainerEmails).toEqual(['first-admin@local', 'second-trainer@local']);
    expect(await api.findExposedDevTrainerEmails()).toEqual(['first-admin@local', 'second-trainer@local']);
  });

  it('не возвращает заблокированную учётку', async () => {
    await api.seedDevTrainers();
    api.setStatus('first-admin@local', 'blocked');

    expect(await api.findExposedDevTrainerEmails()).toEqual(['second-trainer@local']);
  });

  it('не возвращает учётку со сменённым паролем', async () => {
    await api.seedDevTrainers();
    api.setPassword('second-trainer@local', await api.hashPassword('new-secret-1'));

    expect(await api.findExposedDevTrainerEmails()).toEqual(['first-admin@local']);
  });

  it('не возвращает учётку не из DEV_TRAINER_EMAILS с паролем changeme', async () => {
    api.insertTrainer('owner@example.com', await api.hashPassword(api.devTrainerPassword));

    expect(await api.findExposedDevTrainerEmails()).toEqual([]);
  });
});
