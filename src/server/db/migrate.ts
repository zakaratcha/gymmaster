import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { normalizeStoredExerciseNames } from '../exercises/exerciseNames.ts';
import { setExistingExerciseMeasures } from '../exercises/exerciseSeedMeasures.ts';
import { tagExistingSeedExercises } from '../exercises/exerciseSeedTags.ts';
import { DatabaseService } from './database.service.ts';

/** SQL лежит рядом с модулем: `src/server/db/migrations` в dev, `dist/server/db/migrations` в сборке. */
const migrationsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

function readMigration(filename: string): string {
  return fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
}

function runSqlMigration(database: DatabaseService, filename: string): void {
  database.sqlite.exec(readMigration(filename));
}

function hasColumn(database: DatabaseService, table: string, column: string): boolean {
  const columns = database.sqlite.pragma(`table_info(${table})`) as readonly { readonly name: string }[];
  return columns.some(item => item.name === column);
}

/** Миграция с `ALTER TABLE`: в SQLite нет `ADD COLUMN IF NOT EXISTS`, поэтому признак применения — колонка. */
function runSqlMigrationUnlessColumn(database: DatabaseService, filename: string, table: string, column: string): void {
  const sqlite = database.sqlite;
  const sql = readMigration(filename);
  sqlite.transaction(() => {
    if (!hasColumn(database, table, column)) {
      sqlite.exec(sql);
    }
  })();
}

/** Миграция с `DROP COLUMN`: признак применения — колонки уже нет. */
function runSqlMigrationIfColumn(database: DatabaseService, filename: string, table: string, column: string): void {
  const sqlite = database.sqlite;
  const sql = readMigration(filename);
  sqlite.transaction(() => {
    if (hasColumn(database, table, column)) {
      sqlite.exec(sql);
    }
  })();
}

function hasTable(database: DatabaseService, table: string): boolean {
  const row = database.sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
  return row !== undefined;
}

/**
 * Миграция, создающая таблицу: признак применения — сама таблица. `fill` заполняет её один раз, в той же транзакции:
 * при сбое не остаётся и таблицы, и следующий запуск повторит миграцию целиком.
 */
function runSqlMigrationUnlessTable(
  database: DatabaseService,
  filename: string,
  table: string,
  fill: (database: DatabaseService) => void
): void {
  const sqlite = database.sqlite;
  const sql = readMigration(filename);
  sqlite.transaction(() => {
    if (!hasTable(database, table)) {
      sqlite.exec(sql);
      fill(database);
    }
  })();
}

export function migrate(database: DatabaseService): void {
  runSqlMigration(database, '0001_init.sql');
  runSqlMigration(database, '0002_clients.sql');
  runSqlMigration(database, '0003_exercises.sql');
  runSqlMigration(database, '0004_planned_workouts.sql');
  runSqlMigration(database, '0005_workout_sessions.sql');
  runSqlMigration(database, '0006_client_split_tags.sql');
  runSqlMigrationUnlessColumn(database, '0007_session_set_status.sql', 'session_sets', 'status');
  runSqlMigrationIfColumn(database, '0009_drop_planned_exercise_rest.sql', 'planned_exercises', 'rest_seconds');
  runSqlMigrationUnlessColumn(
    database,
    '0010_session_exercise_removed_before.sql',
    'session_exercises',
    'removed_before'
  );
  runSqlMigrationUnlessTable(database, '0011_exercise_tags.sql', 'exercise_tags', tagExistingSeedExercises);
  runSqlMigrationUnlessTable(database, '0012_exercise_measures.sql', 'exercise_measures', setExistingExerciseMeasures);
  runSqlMigrationIfColumn(database, '0013_set_values.sql', 'planned_sets', 'reps');
  normalizeStoredExerciseNames(database);
}

function main(): void {
  const database = DatabaseService.open();
  try {
    migrate(database);
    console.info(`Database migrated: ${database.sqlite.name}`);
  } finally {
    database.close();
  }
}

const directRun =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (directRun) {
  main();
}
