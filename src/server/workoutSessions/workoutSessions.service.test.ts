import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Test } from '@nestjs/testing';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { WorkoutSessionStatus } from '../../services/workoutSessions/workoutSessions.models.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { ConflictError, NotFoundError } from '../common/domainErrors.ts';
import type { DatabaseService } from '../db/database.service.ts';

const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-cancel-workout-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

type SeededSession = {
  readonly clientId: string;
  readonly sessionId: string;
  readonly exerciseRowIds: readonly string[];
  readonly setRowIds: readonly string[];
};

type StoredRows = {
  readonly sessions: number;
  readonly exercises: number;
  readonly sets: number;
  readonly values: number;
};

type WorkoutSessionsService = import('./workoutSessions.service.ts').WorkoutSessionsService;

type ActiveSession = {
  readonly id: string;
  readonly splitTag: string;
};

type DbApi = {
  migrate(): void;
  close(): Promise<void>;
  cancel: WorkoutSessionsService['cancel'];
  create: WorkoutSessionsService['create'];
  insertTrainer(): AuthContext;
  insertClient(auth: AuthContext): string;
  insertSession(auth: AuthContext, status: WorkoutSessionStatus): SeededSession;
  countRows(session: SeededSession): StoredRows;
  poolTags(clientId: string): readonly string[];
  activeSessions(clientId: string): readonly ActiveSession[];
};

async function loadDbApi(database: DatabaseService): Promise<DbApi> {
  const { migrate } = await import('../db/migrate.ts');
  const {
    clients,
    clientSplitTags,
    exercises,
    sessionExercises,
    sessionSets,
    sessionSetValues,
    trainers,
    workoutSessions
  } = await import('../db/schema.ts');
  const { DatabaseModule } = await import('../db/database.module.ts');
  const { WorkoutSessionsModule } = await import('./workoutSessions.module.ts');
  const { WorkoutSessionsService } = await import('./workoutSessions.service.ts');
  const moduleRef = await Test.createTestingModule({
    imports: [DatabaseModule.forRoot(database), WorkoutSessionsModule]
  }).compile();
  const workoutSessionsService = moduleRef.get(WorkoutSessionsService);

  return {
    migrate: () => migrate(database),
    close: () => moduleRef.close(),
    cancel: (trainer, clientId, sessionId) => workoutSessionsService.cancel(trainer, clientId, sessionId),
    create: (trainer, clientId, input) => workoutSessionsService.create(trainer, clientId, input),
    insertTrainer() {
      const id = randomUUID();
      const email = `cancel-${id}@local`;
      const now = new Date().toISOString();
      database.db
        .insert(trainers)
        .values({ id, email, password: 'hash', status: 'active', admin: 0, createdAt: now, updatedAt: now })
        .run();

      return { trainerId: id, email, status: 'active', roles: [] };
    },
    insertClient(auth) {
      const id = randomUUID();
      const now = new Date().toISOString();
      database.db
        .insert(clients)
        .values({ id, trainerId: auth.trainerId, name: 'Анна', createdAt: now, updatedAt: now })
        .run();

      return id;
    },
    insertSession(auth, status) {
      const { db } = database;
      const { trainerId } = auth;
      const clientId = randomUUID();
      const sessionId = randomUUID();
      const now = new Date().toISOString();
      const timestamps = { createdAt: now, updatedAt: now };
      db.insert(clients)
        .values({ id: clientId, trainerId, name: 'Анна', ...timestamps })
        .run();
      db.insert(workoutSessions)
        .values({
          id: sessionId,
          trainerId,
          clientId,
          splitTag: 'ноги',
          status,
          startedAt: now,
          completedAt: status === 'completed' ? now : null,
          ...timestamps
        })
        .run();

      const setRowIds: string[] = [];
      const exerciseRowIds = ['Присед', 'Жим'].map((name, position) => {
        const exerciseId = randomUUID();
        const sessionExerciseId = randomUUID();
        db.insert(exercises)
          .values({ id: exerciseId, trainerId, name: `${name} ${exerciseId}`, ...timestamps })
          .run();
        db.insert(sessionExercises)
          .values({
            id: sessionExerciseId,
            trainerId,
            workoutSessionId: sessionId,
            exerciseId,
            position,
            ...timestamps
          })
          .run();
        for (const setPosition of [0, 1]) {
          const sessionSetId = randomUUID();
          setRowIds.push(sessionSetId);
          db.insert(sessionSets)
            .values({ id: sessionSetId, trainerId, sessionExerciseId, position: setPosition, ...timestamps })
            .run();
          db.insert(sessionSetValues)
            .values([
              { id: randomUUID(), trainerId, sessionSetId, position: 0, readyMeasure: 'weight', value: 80 },
              { id: randomUUID(), trainerId, sessionSetId, position: 1, readyMeasure: 'reps', value: 8 }
            ])
            .run();
        }

        return sessionExerciseId;
      });

      return { clientId, sessionId, exerciseRowIds, setRowIds };
    },
    countRows(session) {
      const { db } = database;

      return {
        sessions: db.select().from(workoutSessions).where(eq(workoutSessions.id, session.sessionId)).all().length,
        exercises: db
          .select()
          .from(sessionExercises)
          .where(eq(sessionExercises.workoutSessionId, session.sessionId))
          .all().length,
        sets: db
          .select()
          .from(sessionSets)
          .where(inArray(sessionSets.sessionExerciseId, [...session.exerciseRowIds]))
          .all().length,
        values: db
          .select()
          .from(sessionSetValues)
          .where(inArray(sessionSetValues.sessionSetId, [...session.setRowIds]))
          .all().length
      };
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
    activeSessions(clientId) {
      return database.db
        .select({ id: workoutSessions.id, splitTag: workoutSessions.splitTag })
        .from(workoutSessions)
        .where(and(eq(workoutSessions.clientId, clientId), eq(workoutSessions.status, 'in_progress')))
        .all();
    }
  };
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

const ALL_ROWS: StoredRows = { sessions: 1, exercises: 2, sets: 4, values: 8 };
const NO_ROWS: StoredRows = { sessions: 0, exercises: 0, sets: 0, values: 0 };

describe('cancel', () => {
  let api: DbApi;
  let auth: AuthContext;

  beforeAll(async () => {
    api = await loadDbApi(database);
    api.migrate();
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(() => {
    auth = api.insertTrainer();
  });

  it('удаляет тренировку в процессе вместе с упражнениями, подходами и их значениями, не трогая другую', async () => {
    const cancelled = api.insertSession(auth, 'in_progress');
    const other = api.insertSession(auth, 'in_progress');
    expect(api.countRows(cancelled)).toEqual(ALL_ROWS);

    await expect(api.cancel(auth, cancelled.clientId, cancelled.sessionId)).resolves.toBeUndefined();

    expect(api.countRows(cancelled)).toEqual(NO_ROWS);
    expect(api.countRows(other)).toEqual(ALL_ROWS);
  });

  it('не удаляет завершённую тренировку', async () => {
    const completed = api.insertSession(auth, 'completed');

    const cancelled = api.cancel(auth, completed.clientId, completed.sessionId);
    await expect(cancelled).rejects.toBeInstanceOf(ConflictError);
    await expect(cancelled).rejects.toMatchObject({ error: 'workout_session_completed' });

    expect(api.countRows(completed)).toEqual(ALL_ROWS);
  });

  it.each(['in_progress', 'completed'] as const)('не находит тренировку другого тренера в статусе %s', async status => {
    const session = api.insertSession(auth, status);

    await expect(api.cancel(api.insertTrainer(), session.clientId, session.sessionId)).rejects.toBeInstanceOf(
      NotFoundError
    );

    expect(api.countRows(session)).toEqual(ALL_ROWS);
  });

  it('не находит тренировку по чужому clientId', async () => {
    const session = api.insertSession(auth, 'in_progress');
    const other = api.insertSession(auth, 'in_progress');

    await expect(api.cancel(auth, other.clientId, session.sessionId)).rejects.toBeInstanceOf(NotFoundError);

    expect(api.countRows(session)).toEqual(ALL_ROWS);
    expect(api.countRows(other)).toEqual(ALL_ROWS);
  });

  it('не находит несуществующую тренировку', async () => {
    const session = api.insertSession(auth, 'in_progress');

    await expect(api.cancel(auth, session.clientId, randomUUID())).rejects.toBeInstanceOf(NotFoundError);

    expect(api.countRows(session)).toEqual(ALL_ROWS);
  });
});

describe('create', () => {
  let api: DbApi;
  let auth: AuthContext;

  beforeAll(async () => {
    api = await loadDbApi(database);
    api.migrate();
  });

  afterAll(async () => {
    await api.close();
  });

  beforeEach(() => {
    auth = api.insertTrainer();
  });

  it('второй одновременный старт клиента отклонён уникальным индексом и не оставляет свой тег в пуле', async () => {
    const clientId = api.insertClient(auth);

    const results = await Promise.allSettled([
      api.create(auth, clientId, { splitTag: 'ноги' }),
      api.create(auth, clientId, { splitTag: 'кардио' })
    ]);

    const fulfilled = results.flatMap((result, index) => (result.status === 'fulfilled' ? [index] : []));
    const rejected = results.flatMap((result): unknown[] => (result.status === 'rejected' ? [result.reason] : []));
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toBeInstanceOf(ConflictError);
    expect(rejected[0]).toMatchObject({ error: 'workout_session_already_in_progress' });

    const startedTag = fulfilled[0] === 0 ? 'ноги' : 'кардио';
    expect(api.activeSessions(clientId).map(session => session.splitTag)).toEqual([startedTag]);
    expect(api.poolTags(clientId)).toEqual([startedTag]);
  });
});
