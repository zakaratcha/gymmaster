import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

import { DatabaseService } from './database.service.ts';

// Путь задаётся после импорта модуля: `open()` читает его при вызове, а не при загрузке.
const rootDir = mkdtempSync(path.join(tmpdir(), 'gm-database-'));
const dbPath = path.join(rootDir, 'nested', 'deeper', 'test.db');
const previousDbPath = process.env.GYMMASTER_DB_PATH;
process.env.GYMMASTER_DB_PATH = dbPath;

afterAll(() => {
  if (previousDbPath === undefined) {
    delete process.env.GYMMASTER_DB_PATH;
  } else {
    process.env.GYMMASTER_DB_PATH = previousDbPath;
  }
  rmSync(rootDir, { recursive: true, force: true });
});

describe('DatabaseService', () => {
  it('open() создаёт каталог и файл БД по GYMMASTER_DB_PATH, заданному после импорта', () => {
    expect(existsSync(path.dirname(dbPath))).toBe(false);

    const database = DatabaseService.open();
    try {
      expect(database.sqlite.name).toBe(dbPath);
      expect(existsSync(dbPath)).toBe(true);
    } finally {
      database.close();
    }
  });

  it('open() включает WAL и внешние ключи', () => {
    const database = DatabaseService.open();
    try {
      expect(database.sqlite.pragma('journal_mode', { simple: true })).toBe('wal');
      expect(database.sqlite.pragma('foreign_keys', { simple: true })).toBe(1);
    } finally {
      database.close();
    }
  });

  it('close() закрывает соединение', () => {
    const database = DatabaseService.open();
    expect(database.sqlite.open).toBe(true);

    database.close();

    expect(database.sqlite.open).toBe(false);
  });
});
