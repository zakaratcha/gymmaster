import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { seedExercises } from '../exercises/exerciseSeed.ts';
import { getSqlite } from './client.ts';

/** SQL лежит рядом с модулем: `src/server/db/migrations` в dev, `dist/server/db/migrations` в сборке. */
const migrationsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

function runSqlMigration(filename: string): void {
  const sql = fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
  getSqlite().exec(sql);
}

export async function migrate(): Promise<void> {
  runSqlMigration('0001_init.sql');
  runSqlMigration('0002_clients.sql');
  runSqlMigration('0003_exercises.sql');
  runSqlMigration('0004_planned_workouts.sql');
  runSqlMigration('0005_workout_sessions.sql');
  runSqlMigration('0006_client_split_tags.sql');
  await seedExercises();
}

async function main(): Promise<void> {
  await migrate();
  console.info(`Database migrated: ${getSqlite().name}`);
}

const directRun =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (directRun) {
  void main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
