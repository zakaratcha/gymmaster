import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Test } from '@nestjs/testing';
import { asc, eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { WorkoutSessionStatus } from '../../services/workoutSessions/workoutSessions.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { NotFoundError } from '../common/domainErrors.ts';
import type { DatabaseService } from '../db/database.service.ts';

const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-split-tags-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

type PlansService = import('../plans/plans.service.ts').PlansService;
type WorkoutSessionsService = import('../workoutSessions/workoutSessions.service.ts').WorkoutSessionsService;
type SplitTagsService = import('./splitTags.service.ts').SplitTagsService;

type DbApi = {
  migrate(): void;
  close(): Promise<void>;
  createPlan: PlansService['create'];
  updatePlan: PlansService['update'];
  createWorkoutSession: WorkoutSessionsService['create'];
  ensureSplitTag: SplitTagsService['ensure'];
  renameSplitTag: SplitTagsService['rename'];
  insertTrainer(id: string): void;
  insertClient(id: string, trainerId: string): void;
  insertPlan(id: string, trainerId: string, clientId: string, splitTag: string): void;
  insertSession(id: string, trainerId: string, clientId: string, splitTag: string, status: WorkoutSessionStatus): void;
  poolTags(clientId: string): readonly string[];
  planTag(id: string): string | undefined;
  sessionTag(id: string): string | undefined;
  exec(statement: string): void;
};

async function loadDbApi(database: DatabaseService): Promise<DbApi> {
  const { migrate } = await import('../db/migrate.ts');
  const { clients, clientSplitTags, plannedWorkouts, trainers, workoutSessions } = await import('../db/schema.ts');
  const { DatabaseModule } = await import('../db/database.module.ts');
  const { PlansModule } = await import('../plans/plans.module.ts');
  const { PlansService } = await import('../plans/plans.service.ts');
  const { WorkoutSessionsModule } = await import('../workoutSessions/workoutSessions.module.ts');
  const { WorkoutSessionsService } = await import('../workoutSessions/workoutSessions.service.ts');
  const { SplitTagsService } = await import('./splitTags.service.ts');
  const moduleRef = await Test.createTestingModule({
    imports: [DatabaseModule.forRoot(database), PlansModule, WorkoutSessionsModule]
  }).compile();
  const plansService = moduleRef.get(PlansService);
  const workoutSessionsService = moduleRef.get(WorkoutSessionsService);
  const splitTagsService = moduleRef.get(SplitTagsService);

  return {
    migrate: () => migrate(database),
    close: () => moduleRef.close(),
    createPlan: (trainer, clientId, input) => plansService.create(trainer, clientId, input),
    updatePlan: (trainer, clientId, planId, input) => plansService.update(trainer, clientId, planId, input),
    createWorkoutSession: (trainer, clientId, input) => workoutSessionsService.create(trainer, clientId, input),
    ensureSplitTag: (trainerId, clientId, tag, now) => splitTagsService.ensure(trainerId, clientId, tag, now),
    renameSplitTag: (trainer, clientId, tag, input) => splitTagsService.rename(trainer, clientId, tag, input),
    insertTrainer(id) {
      const now = new Date().toISOString();
      database.db
        .insert(trainers)
        .values({
          id,
          email: `split-tags-${id}@local`,
          password: 'hash',
          status: 'active',
          admin: 0,
          createdAt: now,
          updatedAt: now
        })
        .run();
    },
    insertClient(id, trainerId) {
      const now = new Date().toISOString();
      database.db.insert(clients).values({ id, trainerId, name: 'Анна', createdAt: now, updatedAt: now }).run();
    },
    insertPlan(id, trainerId, clientId, splitTag) {
      const now = new Date().toISOString();
      database.db
        .insert(plannedWorkouts)
        .values({ id, trainerId, clientId, plannedDate: '2099-12-31', splitTag, createdAt: now, updatedAt: now })
        .run();
    },
    insertSession(id, trainerId, clientId, splitTag, status) {
      const now = new Date().toISOString();
      database.db
        .insert(workoutSessions)
        .values({
          id,
          trainerId,
          clientId,
          splitTag,
          status,
          startedAt: now,
          completedAt: status === 'completed' ? now : null,
          createdAt: now,
          updatedAt: now
        })
        .run();
    },
    poolTags(clientId) {
      return database.db
        .select({ tag: clientSplitTags.tag })
        .from(clientSplitTags)
        .where(eq(clientSplitTags.clientId, clientId))
        .orderBy(asc(clientSplitTags.createdAt), sql`rowid`)
        .all()
        .map(row => row.tag);
    },
    planTag(id) {
      return database.db
        .select({ splitTag: plannedWorkouts.splitTag })
        .from(plannedWorkouts)
        .where(eq(plannedWorkouts.id, id))
        .get()?.splitTag;
    },
    sessionTag(id) {
      return database.db
        .select({ splitTag: workoutSessions.splitTag })
        .from(workoutSessions)
        .where(eq(workoutSessions.id, id))
        .get()?.splitTag;
    },
    exec(statement) {
      database.sqlite.exec(statement);
    }
  };
}

const REJECT_TRIGGER = 'test_reject_split_tag_write';

function rejectWrites(api: DbApi, event: 'INSERT' | 'UPDATE', table: 'planned_workouts' | 'workout_sessions'): void {
  api.exec(
    `CREATE TRIGGER ${REJECT_TRIGGER} BEFORE ${event} ON ${table} BEGIN SELECT RAISE(ABORT, 'rejected by test'); END`
  );
}

let database: DatabaseService;

beforeAll(async () => {
  const { DatabaseService } = await import('../db/database.service.ts');
  database = DatabaseService.open();
});

afterAll(() => {
  database.close();
  rmSync(dbDir, { recursive: true, force: true });
});

describe('сведение тега к пулу внутри транзакций', () => {
  let api: DbApi;
  let auth: AuthContext;
  let clientId = '';

  beforeAll(async () => {
    api = await loadDbApi(database);
    api.migrate();
    const trainerId = randomUUID();
    api.insertTrainer(trainerId);
    auth = { trainerId, email: `split-tags-${trainerId}@local`, status: 'active', roles: [] };
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(() => {
    clientId = randomUUID();
    api.insertClient(clientId, auth.trainerId);
  });

  afterEach(() => {
    api.exec(`DROP TRIGGER IF EXISTS ${REJECT_TRIGGER}`);
  });

  it('отказ записи тренировки откатывает добавление тега в пул', async () => {
    rejectWrites(api, 'INSERT', 'workout_sessions');

    await expect(api.createWorkoutSession(auth, clientId, { splitTag: 'кардио' })).rejects.toThrow('rejected by test');
    expect(api.poolTags(clientId)).toEqual([]);
  });

  it('отказ записи нового плана откатывает добавление тега в пул', async () => {
    rejectWrites(api, 'INSERT', 'planned_workouts');

    await expect(
      api.createPlan(auth, clientId, { plannedDate: '2099-12-31', splitTag: 'спина', exercises: [] })
    ).rejects.toThrow('rejected by test');
    expect(api.poolTags(clientId)).toEqual([]);
  });

  it('отказ изменения плана откатывает добавление тега в пул', async () => {
    const created = await api.createPlan(auth, clientId, {
      plannedDate: '2099-12-31',
      splitTag: 'ноги',
      exercises: []
    });
    if (created === undefined) {
      throw new Error('План не создан');
    }
    rejectWrites(api, 'UPDATE', 'planned_workouts');

    await expect(api.updatePlan(auth, clientId, created.plan.id, { splitTag: 'плечи' })).rejects.toThrow(
      'rejected by test'
    );
    expect(api.poolTags(clientId)).toEqual(['ноги']);
  });

  it('старт с плана, сохранённого до пула, записывает тег в написании пула', async () => {
    api.ensureSplitTag(auth.trainerId, clientId, 'ноги', new Date().toISOString());
    const planId = randomUUID();
    api.insertPlan(planId, auth.trainerId, clientId, 'Ноги');

    const started = await api.createWorkoutSession(auth, clientId, { plannedWorkoutId: planId });

    expect(started?.workoutSession.splitTag).toBe('ноги');
    expect(api.poolTags(clientId)).toEqual(['ноги']);
  });
});

describe('renameSplitTag', () => {
  let api: DbApi;
  let auth: AuthContext;
  let clientId = '';

  beforeAll(async () => {
    api = await loadDbApi(database);
    api.migrate();
    const trainerId = randomUUID();
    api.insertTrainer(trainerId);
    auth = { trainerId, email: `split-tags-${trainerId}@local`, status: 'active', roles: [] };
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(() => {
    clientId = randomUUID();
    api.insertClient(clientId, auth.trainerId);
  });

  afterEach(() => {
    api.exec(`DROP TRIGGER IF EXISTS ${REJECT_TRIGGER}`);
  });

  function seedPool(targetClientId: string, tags: readonly string[]): void {
    tags.forEach((tag, index) => {
      api.ensureSplitTag(
        auth.trainerId,
        targetClientId,
        tag,
        new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString()
      );
    });
  }

  function seedPlan(targetClientId: string, splitTag: string): string {
    const id = randomUUID();
    api.insertPlan(id, auth.trainerId, targetClientId, splitTag);
    return id;
  }

  function seedSession(splitTag: string, status: WorkoutSessionStatus): string {
    const id = randomUUID();
    api.insertSession(id, auth.trainerId, clientId, splitTag, status);
    return id;
  }

  it('тега нет в пуле — не найдено, ничего не меняется', async () => {
    seedPool(clientId, ['ногм']);
    const planId = seedPlan(clientId, 'спина');

    await expect(api.renameSplitTag(auth, clientId, 'спина', { tag: 'плечи' })).rejects.toBeInstanceOf(NotFoundError);
    expect(api.poolTags(clientId)).toEqual(['ногм']);
    expect(api.planTag(planId)).toBe('спина');
  });

  it('клиент другого тренера — не найдено, пул не меняется', async () => {
    seedPool(clientId, ['ногм']);
    const otherTrainerId = randomUUID();
    api.insertTrainer(otherTrainerId);
    const otherAuth: AuthContext = { trainerId: otherTrainerId, email: 'other@local', status: 'active', roles: [] };

    await expect(api.renameSplitTag(otherAuth, clientId, 'ногм', { tag: 'ноги' })).rejects.toBeInstanceOf(
      NotFoundError
    );
    expect(api.poolTags(clientId)).toEqual(['ногм']);
  });

  it('переименованный тег, найденный без учёта регистра, остаётся на своём месте', async () => {
    seedPool(clientId, ['ногм', 'верх']);

    const result = await api.renameSplitTag(auth, clientId, 'НОГМ', { tag: 'ноги' });

    expect(result).toEqual({ splitTags: ['ноги', 'верх'] });
    expect(api.poolTags(clientId)).toEqual(['ноги', 'верх']);
  });

  it('смена регистра меняет написание тега в пуле и в планах', async () => {
    seedPool(clientId, ['ноги', 'верх']);
    const planId = seedPlan(clientId, 'ноги');

    const result = await api.renameSplitTag(auth, clientId, 'ноги', { tag: 'Ноги' });

    expect(result).toEqual({ splitTags: ['Ноги', 'верх'] });
    expect(api.planTag(planId)).toBe('Ноги');
  });

  it('переименование в существующий тег объединяет теги с написанием и местом цели', async () => {
    seedPool(clientId, ['ноги', 'верх', 'ногм']);
    const planId = seedPlan(clientId, 'ногм');
    const sessionId = seedSession('ногм', 'completed');

    const result = await api.renameSplitTag(auth, clientId, 'ногм', { tag: 'Ноги' });

    expect(result).toEqual({ splitTags: ['ноги', 'верх'] });
    expect(api.planTag(planId)).toBe('ноги');
    expect(api.sessionTag(sessionId)).toBe('ноги');
  });

  it('меняет тег планов и тренировок обоих статусов, включая строки в другом регистре', async () => {
    seedPool(clientId, ['ногм']);
    const planId = seedPlan(clientId, 'ногм');
    const legacyPlanId = seedPlan(clientId, 'НОГМ');
    const otherPlanId = seedPlan(clientId, 'верх');
    const activeId = seedSession('Ногм', 'in_progress');
    const completedId = seedSession('ногм', 'completed');
    const otherSessionId = seedSession('верх', 'completed');

    await api.renameSplitTag(auth, clientId, 'ногм', { tag: 'ноги' });

    expect(api.planTag(planId)).toBe('ноги');
    expect(api.planTag(legacyPlanId)).toBe('ноги');
    expect(api.planTag(otherPlanId)).toBe('верх');
    expect(api.sessionTag(activeId)).toBe('ноги');
    expect(api.sessionTag(completedId)).toBe('ноги');
    expect(api.sessionTag(otherSessionId)).toBe('верх');
  });

  it('не меняет пул и планы другого клиента', async () => {
    const otherClientId = randomUUID();
    api.insertClient(otherClientId, auth.trainerId);
    seedPool(clientId, ['ногм']);
    seedPool(otherClientId, ['ногм']);
    const otherPlanId = seedPlan(otherClientId, 'ногм');

    await api.renameSplitTag(auth, clientId, 'ногм', { tag: 'ноги' });

    expect(api.poolTags(otherClientId)).toEqual(['ногм']);
    expect(api.planTag(otherPlanId)).toBe('ногм');
  });

  it('отказ записи тренировок откатывает пул и планы', async () => {
    seedPool(clientId, ['ногм', 'ноги']);
    const planId = seedPlan(clientId, 'ногм');
    const sessionId = seedSession('ногм', 'completed');
    rejectWrites(api, 'UPDATE', 'workout_sessions');

    await expect(api.renameSplitTag(auth, clientId, 'ногм', { tag: 'ноги' })).rejects.toThrow('rejected by test');
    expect(api.poolTags(clientId)).toEqual(['ногм', 'ноги']);
    expect(api.planTag(planId)).toBe('ногм');
    expect(api.sessionTag(sessionId)).toBe('ногм');
  });
});
