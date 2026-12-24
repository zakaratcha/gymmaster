import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { DatabaseService } from './database.service.ts';

const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-migrate-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

const migrationsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

/**
 * Схема до таблиц тегов и мер. `0009` пропущена: она удаляет `planned_exercises.rest_seconds`, которой в нынешней `0004`
 * нет; `migrate` выполняет её только при наличии колонки.
 */
const MIGRATIONS_BEFORE_TAGS = [
  '0001_init.sql',
  '0002_clients.sql',
  '0003_exercises.sql',
  '0004_planned_workouts.sql',
  '0005_workout_sessions.sql',
  '0006_client_split_tags.sql',
  '0007_session_set_status.sql',
  '0010_session_exercise_removed_before.sql'
] as const;

type DbApi = {
  readonly sqlite: DatabaseService['sqlite'];
  migrate(): void;
  close(): void;
};

type TagRow = { readonly kind: string; readonly tag: string };
type MeasureRow = { readonly ready_measure: string | null };

const NOW = '2026-01-01T00:00:00.000Z';
const trainerId = randomUUID();
const benchPressId = randomUUID();
const plankId = randomUUID();
const sumoPullId = randomUUID();

let api: DbApi;

async function loadDbApi(): Promise<DbApi> {
  const { migrate } = await import('./migrate.ts');
  const { DatabaseService } = await import('./database.service.ts');
  const database = DatabaseService.open();

  return {
    sqlite: database.sqlite,
    migrate: () => migrate(database),
    close: () => database.close()
  };
}

function insertExercise(id: string, ownerId: string, name: string, archivedAt: string | null): void {
  api.sqlite
    .prepare(
      'INSERT INTO exercises (id, trainer_id, name, notes, archived_at, created_at, updated_at) VALUES (?, ?, ?, NULL, ?, ?, ?)'
    )
    .run(id, ownerId, name, archivedAt, NOW, NOW);
}

/** Упражнение несуществующего тренера: вставка тега или меры для него нарушает внешний ключ `trainer_id`. */
function insertBrokenExercise(name: string): string {
  const id = randomUUID();
  api.sqlite.pragma('foreign_keys = OFF');
  try {
    insertExercise(id, randomUUID(), name, null);
  } finally {
    api.sqlite.pragma('foreign_keys = ON');
  }
  return id;
}

function deleteExercise(id: string): void {
  api.sqlite.prepare('DELETE FROM exercises WHERE id = ?').run(id);
}

function hasTable(table: string): boolean {
  return api.sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) !== undefined;
}

function tags(exerciseId: string): readonly TagRow[] {
  return api.sqlite
    .prepare('SELECT kind, tag FROM exercise_tags WHERE exercise_id = ? ORDER BY kind, tag')
    .all(exerciseId) as TagRow[];
}

function measures(exerciseId: string): readonly (string | null)[] {
  return (
    api.sqlite
      .prepare('SELECT ready_measure FROM exercise_measures WHERE exercise_id = ? ORDER BY position')
      .all(exerciseId) as MeasureRow[]
  ).map(row => row.ready_measure);
}

/** Схема и все строки всех таблиц в порядке `rowid`. */
function snapshot(): unknown {
  const schema = api.sqlite
    .prepare("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name")
    .all() as { readonly type: string; readonly name: string }[];
  const rows = Object.fromEntries(
    schema
      .filter(item => item.type === 'table')
      .map(item => [item.name, api.sqlite.prepare(`SELECT * FROM "${item.name}" ORDER BY rowid`).all()])
  );
  return { schema, rows };
}

const benchPressTags = [
  { kind: 'equipment', tag: 'free_weight' },
  { kind: 'muscle_group', tag: 'chest' },
  { kind: 'muscle_group', tag: 'triceps' }
];
const plankTags = [
  { kind: 'equipment', tag: 'none' },
  { kind: 'muscle_group', tag: 'abs' }
];

beforeAll(async () => {
  api = await loadDbApi();
  for (const filename of MIGRATIONS_BEFORE_TAGS) {
    api.sqlite.exec(readFileSync(path.join(migrationsDir, filename), 'utf8'));
  }
  api.sqlite
    .prepare(
      "INSERT INTO trainers (id, email, password, status, admin, created_at, updated_at) VALUES (?, 'migrate@local', 'hash', 'active', 0, ?, ?)"
    )
    .run(trainerId, NOW, NOW);
  insertExercise(benchPressId, trainerId, 'Жим лёжа', null);
  insertExercise(plankId, trainerId, 'Планка', NOW);
  insertExercise(sumoPullId, trainerId, 'Тяга сумо', null);
});

afterAll(() => {
  api.close();
  rmSync(dbDir, { recursive: true, force: true });
});

describe('migrate', () => {
  it('создаёт таблицу тегов и мер вместе с заполнением: при сбое — ни таблицы, ни строк, повтор заполняет', () => {
    const brokenSeedExerciseId = insertBrokenExercise('Отжимания');

    expect(() => api.migrate()).toThrow();
    expect(hasTable('exercise_tags')).toBe(false);
    expect(hasTable('exercise_measures')).toBe(false);

    deleteExercise(brokenSeedExerciseId);
    const brokenOwnExerciseId = insertBrokenExercise('Своё упражнение');

    expect(() => api.migrate()).toThrow();
    expect(hasTable('exercise_tags')).toBe(true);
    expect(tags(benchPressId)).toEqual(benchPressTags);
    expect(tags(plankId)).toEqual(plankTags);
    expect(tags(sumoPullId)).toEqual([]);
    expect(hasTable('exercise_measures')).toBe(false);
    expect(hasTable('custom_measures')).toBe(false);

    deleteExercise(brokenOwnExerciseId);

    api.migrate();
    expect(measures(benchPressId)).toEqual(['weight', 'reps']);
    expect(measures(plankId)).toEqual(['time']);
    expect(measures(sumoPullId)).toEqual(['weight', 'reps']);
    expect(tags(benchPressId)).toEqual(benchPressTags);
    expect(tags(plankId)).toEqual(plankTags);
    expect(tags(sumoPullId)).toEqual([]);

    const before = snapshot();
    api.migrate();
    expect(snapshot()).toEqual(before);
  });
});
