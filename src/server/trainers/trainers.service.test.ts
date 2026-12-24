import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ConflictError, NotFoundError } from '../common/domainErrors.ts';

const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-trainers-admin-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

type TrainerSnapshot = {
  readonly id: string;
  readonly email: string;
  readonly password: string;
  readonly status: string;
  readonly admin: number;
  readonly updatedAt: string;
};

type TrainersService = import('./trainers.service.ts').TrainersService;

type DbApi = {
  readonly service: TrainersService;
  readonly trainerEmailConflictError: string;
  readonly exerciseSeedNames: readonly string[];
  migrate(): void;
  close(): Promise<void>;
  verifyPassword(plain: string, hash: string): Promise<boolean>;
  issueSession(trainerId: string, expectedPasswordHash: string): string | undefined;
  clearTrainers(): void;
  trainers(): readonly TrainerSnapshot[];
  trainer(email: string): TrainerSnapshot | undefined;
  exerciseNames(trainerId: string): readonly string[];
  exerciseCount(): number;
  sessionIds(trainerId: string): readonly string[];
  setStatus(email: string, status: 'active' | 'blocked'): void;
  exec(sql: string): void;
};

async function loadDbApi(): Promise<DbApi> {
  const { eq } = await import('drizzle-orm');
  const { migrate } = await import('../db/migrate.ts');
  const { DatabaseService } = await import('../db/database.service.ts');
  const { exercises, sessions, trainers } = await import('../db/schema.ts');
  const { verifyPassword } = await import('../auth/password.ts');
  const { DEFAULT_AUTH_SETTINGS } = await import('../auth/authSettings.models.ts');
  const { AuthSettingsModule } = await import('../auth/authSettings.module.ts');
  const { SessionsService } = await import('../auth/sessions.service.ts');
  const { exerciseSeedNames } = await import('../../services/exercises/exerciseSeed.models.ts');
  const { DatabaseModule } = await import('../db/database.module.ts');
  const { TrainersModule } = await import('./trainers.module.ts');
  const { TrainersService, TRAINER_EMAIL_CONFLICT_ERROR } = await import('./trainers.service.ts');
  const database = DatabaseService.open();
  const moduleRef = await Test.createTestingModule({
    imports: [AuthSettingsModule.forRoot(DEFAULT_AUTH_SETTINGS), DatabaseModule.forRoot(database), TrainersModule]
  }).compile();
  const service = moduleRef.get(TrainersService);
  const sessionsService = moduleRef.get(SessionsService, { strict: false });

  const readTrainers = (): readonly TrainerSnapshot[] =>
    database.db
      .select()
      .from(trainers)
      .all()
      .map(({ id, email, password, status, admin, updatedAt }) => ({ id, email, password, status, admin, updatedAt }));

  return {
    service,
    trainerEmailConflictError: TRAINER_EMAIL_CONFLICT_ERROR,
    exerciseSeedNames,
    migrate: () => migrate(database),
    async close() {
      await moduleRef.close();
      database.close();
    },
    verifyPassword,
    issueSession: (trainerId, expectedPasswordHash) => sessionsService.issue(trainerId, expectedPasswordHash),
    clearTrainers() {
      database.db.delete(exercises).run();
      database.db.delete(sessions).run();
      database.db.delete(trainers).run();
    },
    trainers: readTrainers,
    trainer(email) {
      return readTrainers().find(row => row.email === email);
    },
    exerciseNames(trainerId) {
      return database.db
        .select()
        .from(exercises)
        .where(eq(exercises.trainerId, trainerId))
        .all()
        .map(row => row.name);
    },
    exerciseCount() {
      return database.db.select().from(exercises).all().length;
    },
    sessionIds(trainerId) {
      return database.db
        .select()
        .from(sessions)
        .where(eq(sessions.trainerId, trainerId))
        .all()
        .map(row => row.id);
    },
    setStatus(email, status) {
      database.db.update(trainers).set({ status }).where(eq(trainers.email, email)).run();
    },
    exec(sql) {
      database.sqlite.exec(sql);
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

afterAll(async () => {
  await api.close();
  rmSync(dbDir, { recursive: true, force: true });
});

describe('createTrainerAccount', () => {
  it('с platformAdmin: true создаёт активную учётку с ролью, паролем и стартовым справочником', async () => {
    const result = await api.service.create(
      { email: 'owner@example.com', password: 'secret-123' },
      { platformAdmin: true }
    );

    const row = api.trainer('owner@example.com');
    expect(result).toEqual({ trainer: { id: row?.id, email: 'owner@example.com', status: 'active' } });
    expect(row).toMatchObject({ status: 'active', admin: 1 });
    expect(await api.verifyPassword('secret-123', row?.password ?? '')).toBe(true);
    expectSeedExercises(api.exerciseNames(row?.id ?? ''));
  });

  it('с platformAdmin: false создаёт учётку без роли со стартовым справочником', async () => {
    const result = await api.service.create(
      { email: 'trainer@example.com', password: 'secret-123' },
      { platformAdmin: false }
    );

    const row = api.trainer('trainer@example.com');
    expect(result.trainer).toEqual({ id: row?.id, email: 'trainer@example.com', status: 'active' });
    expect(row).toMatchObject({ status: 'active', admin: 0 });
    expectSeedExercises(api.exerciseNames(row?.id ?? ''));
  });

  it('на занятый email отвечает 409 и не меняет существующую учётку', async () => {
    await api.service.create({ email: 'trainer@example.com', password: 'secret-123' }, { platformAdmin: false });
    const before = api.trainers();
    const exercisesBefore = api.exerciseCount();

    const result = api.service.create(
      { email: 'trainer@example.com', password: 'other-secret' },
      { platformAdmin: true }
    );

    await expect(result).rejects.toThrow(ConflictError);
    await expect(result).rejects.toMatchObject({ error: api.trainerEmailConflictError });
    expect(api.trainers()).toEqual(before);
    expect(api.exerciseCount()).toBe(exercisesBefore);
  });

  it('при сбое сида упражнений не сохраняет ни учётку, ни упражнения', async () => {
    api.exec(
      "CREATE TRIGGER fail_exercise_seed BEFORE INSERT ON exercises BEGIN SELECT RAISE(ABORT, 'seed failed'); END;"
    );
    try {
      await expect(
        api.service.create({ email: 'owner@example.com', password: 'secret-123' }, { platformAdmin: true })
      ).rejects.toThrow('seed failed');
    } finally {
      api.exec('DROP TRIGGER fail_exercise_seed;');
    }

    expect(api.trainers()).toEqual([]);
    expect(api.exerciseCount()).toBe(0);
  });
});

describe('setPlatformAdmin', () => {
  let trainerId = '';
  let sessionToken = '';

  beforeEach(async () => {
    await api.service.create({ email: 'trainer@example.com', password: 'secret-123' }, { platformAdmin: false });
    const row = api.trainer('trainer@example.com');
    trainerId = row?.id ?? '';
    sessionToken = api.issueSession(trainerId, row?.password ?? '') ?? '';
    expect(sessionToken).not.toBe('');
  });

  it('выдаёт и снимает роль', async () => {
    expect(await api.service.setPlatformAdmin('trainer@example.com', true)).toBe(true);
    expect(api.trainer('trainer@example.com')?.admin).toBe(1);

    expect(await api.service.setPlatformAdmin('trainer@example.com', false)).toBe(true);
    expect(api.trainer('trainer@example.com')?.admin).toBe(0);
  });

  it('обновляет updatedAt при изменении роли', async () => {
    const before = api.trainer('trainer@example.com');
    await new Promise(resolve => setTimeout(resolve, 5));

    await api.service.setPlatformAdmin('trainer@example.com', true);

    expect(api.trainer('trainer@example.com')?.updatedAt).not.toBe(before?.updatedAt);
  });

  it('при неизменной роли отвечает changed: false и не меняет updatedAt', async () => {
    const before = api.trainer('trainer@example.com');
    expect(await api.service.setPlatformAdmin('trainer@example.com', false)).toBe(false);
    expect(api.trainer('trainer@example.com')).toEqual(before);

    await api.service.setPlatformAdmin('trainer@example.com', true);
    const granted = api.trainer('trainer@example.com');
    await new Promise(resolve => setTimeout(resolve, 5));

    expect(await api.service.setPlatformAdmin('trainer@example.com', true)).toBe(false);
    expect(api.trainer('trainer@example.com')).toEqual(granted);
  });

  it('отвечает not_found для отсутствующей учётки и не создаёт её', async () => {
    await expect(api.service.setPlatformAdmin('ghost@example.com', true)).rejects.toThrow(NotFoundError);
    expect(api.trainers().map(row => row.email)).toEqual(['trainer@example.com']);
  });

  it('находит учётку по email в другом регистре и с пробелами', async () => {
    expect(await api.service.setPlatformAdmin('  Trainer@Example.COM ', true)).toBe(true);
    expect(api.trainer('trainer@example.com')?.admin).toBe(1);
  });

  it('не меняет пароль, статус и сессии учётки', async () => {
    api.setStatus('trainer@example.com', 'blocked');
    const before = api.trainer('trainer@example.com');

    await api.service.setPlatformAdmin('trainer@example.com', true);
    const granted = api.trainer('trainer@example.com');
    expect(granted).toMatchObject({ password: before?.password, status: 'blocked', admin: 1 });
    expect(api.sessionIds(trainerId)).toEqual([sessionToken]);

    await api.service.setPlatformAdmin('trainer@example.com', false);
    expect(api.trainer('trainer@example.com')).toMatchObject({
      password: before?.password,
      status: 'blocked',
      admin: 0
    });
    expect(api.sessionIds(trainerId)).toEqual([sessionToken]);
  });
});
