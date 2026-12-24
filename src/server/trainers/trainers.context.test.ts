import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { DatabaseService } from '../db/database.service.ts';
import { migrate } from '../db/migrate.ts';
import { createTrainersContext } from './trainers.context.ts';
import { TrainersService } from './trainers.service.ts';

// Временная БД вместо dev-БД; открывается в `beforeAll`, после того как задан путь.
const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-trainers-context-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

describe('createTrainersContext', () => {
  let database: DatabaseService;

  beforeAll(() => {
    database = DatabaseService.open();
    migrate(database);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(() => {
    database.close();
    rmSync(dbDir, { recursive: true, force: true });
  });

  it('работает на переданном DatabaseService, своего соединения не открывает и не закрывает его', async () => {
    const open = vi.spyOn(DatabaseService, 'open');

    const context = await createTrainersContext(database);
    try {
      expect(context.get(DatabaseService)).toBe(database);
      expect(await context.get(TrainersService).isEmailTaken('nobody@local')).toBe(false);
    } finally {
      await context.close();
    }

    expect(open).not.toHaveBeenCalled();
    expect(database.sqlite.open).toBe(true);
  });
});
