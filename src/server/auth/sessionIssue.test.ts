import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-session-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

type IssueSession = (trainerId: string, expectedPasswordHash: string) => string | undefined;

type DbApi = {
  migrate(): void;
  close(): Promise<void>;
  hashPassword(plain: string): Promise<string>;
  issueSession: IssueSession;
  insertTrainer(id: string, email: string, passwordHash: string): void;
  replacePassword(id: string, passwordHash: string): void;
  setStatus(id: string, status: 'active' | 'blocked'): void;
  sessionCount(trainerId: string): number;
  clearSessions(trainerId: string): void;
};

async function loadDbApi(): Promise<DbApi> {
  const { Test } = await import('@nestjs/testing');
  const { migrate } = await import('../db/migrate.ts');
  const { DatabaseModule } = await import('../db/database.module.ts');
  const { DatabaseService } = await import('../db/database.service.ts');
  const { sessions, trainers } = await import('../db/schema.ts');
  const { DEFAULT_AUTH_SETTINGS } = await import('./authSettings.models.ts');
  const { AuthSettingsModule } = await import('./authSettings.module.ts');
  const { hashPassword } = await import('./password.ts');
  const { SessionsService } = await import('./sessions.service.ts');

  const database = DatabaseService.open();
  const moduleRef = await Test.createTestingModule({
    imports: [AuthSettingsModule.forRoot(DEFAULT_AUTH_SETTINGS), DatabaseModule.forRoot(database)],
    providers: [SessionsService]
  }).compile();
  const sessionsService = moduleRef.get(SessionsService);

  return {
    migrate: () => migrate(database),
    async close() {
      await moduleRef.close();
      database.close();
    },
    hashPassword,
    issueSession: (trainerId, expectedPasswordHash) => sessionsService.issue(trainerId, expectedPasswordHash),
    insertTrainer(id, email, passwordHash) {
      const now = new Date().toISOString();
      database.db
        .insert(trainers)
        .values({
          id,
          email,
          password: passwordHash,
          status: 'active',
          admin: 0,
          createdAt: now,
          updatedAt: now
        })
        .run();
    },
    replacePassword(id, passwordHash) {
      database.db
        .update(trainers)
        .set({ password: passwordHash, updatedAt: new Date().toISOString() })
        .where(eq(trainers.id, id))
        .run();
    },
    setStatus(id, status) {
      database.db
        .update(trainers)
        .set({ status, updatedAt: new Date().toISOString() })
        .where(eq(trainers.id, id))
        .run();
    },
    sessionCount(trainerId) {
      return database.db.select().from(sessions).where(eq(sessions.trainerId, trainerId)).all().length;
    },
    clearSessions(trainerId) {
      database.db.delete(sessions).where(eq(sessions.trainerId, trainerId)).run();
    }
  };
}

describe('SessionsService.issue', () => {
  let api: DbApi;
  const trainerId = randomUUID();
  let currentHash = '';

  beforeAll(async () => {
    api = await loadDbApi();
    api.migrate();
    currentHash = await api.hashPassword('secret-123');
    api.insertTrainer(trainerId, `race-${trainerId}@local`, currentHash);
  });

  afterAll(async () => {
    await api.close();
    rmSync(dbDir, { recursive: true, force: true });
  });

  it('выдаёт сессию, пока хэш и статус не изменились', () => {
    const token = api.issueSession(trainerId, currentHash);
    expect(token).toEqual(expect.any(String));
    expect(api.sessionCount(trainerId)).toBe(1);
  });

  it('не выдаёт сессию по хэшу, который уже сменён', async () => {
    const staleHash = currentHash;
    currentHash = await api.hashPassword('temp-pass-1');
    api.replacePassword(trainerId, currentHash);
    api.clearSessions(trainerId);

    expect(api.issueSession(trainerId, staleHash)).toBeUndefined();
    expect(api.sessionCount(trainerId)).toBe(0);
  });

  it('не выдаёт сессию заблокированной учётке', () => {
    api.setStatus(trainerId, 'blocked');
    expect(api.issueSession(trainerId, currentHash)).toBeUndefined();
    api.setStatus(trainerId, 'active');
  });
});
