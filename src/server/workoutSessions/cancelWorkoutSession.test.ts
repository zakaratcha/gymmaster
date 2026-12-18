import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { WorkoutSessionStatus } from '../../services/workoutSessions/workoutSessions.models.ts';
import type { AuthContext } from '../auth/authContext.ts';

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

type DbApi = {
  migrate(): void;
  cancel(auth: AuthContext, clientId: string, sessionId: string): Promise<true | undefined>;
  completedError: new () => Error;
  insertTrainer(): AuthContext;
  insertSession(auth: AuthContext, status: WorkoutSessionStatus): SeededSession;
  countRows(session: SeededSession): StoredRows;
};

async function loadDbApi(): Promise<DbApi> {
  const { migrate } = await import('../db/migrate.ts');
  const { getDb } = await import('../db/client.ts');
  const { clients, exercises, sessionExercises, sessionSets, sessionSetValues, trainers, workoutSessions } =
    await import('../db/schema.ts');
  const { cancelWorkoutSession, WorkoutSessionCompletedError } = await import('./workoutSessionsService.ts');

  return {
    migrate,
    cancel: cancelWorkoutSession,
    completedError: WorkoutSessionCompletedError,
    insertTrainer() {
      const id = randomUUID();
      const email = `cancel-${id}@local`;
      const now = new Date().toISOString();
      getDb()
        .insert(trainers)
        .values({ id, email, password: 'hash', status: 'active', admin: 0, createdAt: now, updatedAt: now })
        .run();

      return { trainerId: id, email, status: 'active', roles: [] };
    },
    insertSession(auth, status) {
      const db = getDb();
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
      const db = getDb();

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
    }
  };
}

const ALL_ROWS: StoredRows = { sessions: 1, exercises: 2, sets: 4, values: 8 };
const NO_ROWS: StoredRows = { sessions: 0, exercises: 0, sets: 0, values: 0 };

describe('cancelWorkoutSession', () => {
  let api: DbApi;
  let auth: AuthContext;

  beforeAll(async () => {
    api = await loadDbApi();
    api.migrate();
  });

  beforeEach(() => {
    auth = api.insertTrainer();
  });

  afterAll(() => {
    rmSync(dbDir, { recursive: true, force: true });
  });

  it('удаляет тренировку в процессе вместе с упражнениями, подходами и их значениями, не трогая другую', async () => {
    const cancelled = api.insertSession(auth, 'in_progress');
    const other = api.insertSession(auth, 'in_progress');
    expect(api.countRows(cancelled)).toEqual(ALL_ROWS);

    await expect(api.cancel(auth, cancelled.clientId, cancelled.sessionId)).resolves.toBe(true);

    expect(api.countRows(cancelled)).toEqual(NO_ROWS);
    expect(api.countRows(other)).toEqual(ALL_ROWS);
  });

  it('не удаляет завершённую тренировку', async () => {
    const completed = api.insertSession(auth, 'completed');

    await expect(api.cancel(auth, completed.clientId, completed.sessionId)).rejects.toBeInstanceOf(api.completedError);

    expect(api.countRows(completed)).toEqual(ALL_ROWS);
  });

  it.each(['in_progress', 'completed'] as const)('не находит тренировку другого тренера в статусе %s', async status => {
    const session = api.insertSession(auth, status);

    await expect(api.cancel(api.insertTrainer(), session.clientId, session.sessionId)).resolves.toBeUndefined();

    expect(api.countRows(session)).toEqual(ALL_ROWS);
  });

  it('не находит тренировку по чужому clientId', async () => {
    const session = api.insertSession(auth, 'in_progress');
    const other = api.insertSession(auth, 'in_progress');

    await expect(api.cancel(auth, other.clientId, session.sessionId)).resolves.toBeUndefined();

    expect(api.countRows(session)).toEqual(ALL_ROWS);
    expect(api.countRows(other)).toEqual(ALL_ROWS);
  });

  it('не находит несуществующую тренировку', async () => {
    const session = api.insertSession(auth, 'in_progress');

    await expect(api.cancel(auth, session.clientId, randomUUID())).resolves.toBeUndefined();

    expect(api.countRows(session)).toEqual(ALL_ROWS);
  });
});
