import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';

import { hashPassword, verifyPassword } from '../auth/password.ts';
import { ExerciseSeedService } from '../exercises/exerciseSeed.service.ts';
import { ExerciseTagsService } from '../exercises/exerciseTags.service.ts';
import { MeasuresService } from '../measures/measures.service.ts';
import { MeasureUsageService } from '../measures/measureUsage.service.ts';
import type { DatabaseService } from './database.service.ts';
import { trainers } from './schema.ts';

/** Dev-only пароль dev-учёток (ADMIN-BOOT-001): опубликован в README. */
export const DEV_TRAINER_PASSWORD = 'changeme';

const DEV_TRAINERS = [
  { email: 'first-admin@local', admin: 1 },
  { email: 'second-trainer@local', admin: 0 }
] as const;

export const DEV_TRAINER_EMAILS: readonly string[] = DEV_TRAINERS.map(trainer => trainer.email);

async function devTrainerExists(database: DatabaseService, email: string): Promise<boolean> {
  const rows = await database.db.select({ id: trainers.id }).from(trainers).where(eq(trainers.email, email)).limit(1);
  return rows.length > 0;
}

/** Создаёт отсутствующие dev-учётки со стартовым справочником; существующие не меняет. Только для dev-сервера. */
export async function seedDevTrainers(database: DatabaseService): Promise<void> {
  const db = database.db;
  const exerciseSeed = new ExerciseSeedService(
    database,
    new ExerciseTagsService(database),
    new MeasuresService(database, new MeasureUsageService(database))
  );

  for (const devTrainer of DEV_TRAINERS) {
    if (await devTrainerExists(database, devTrainer.email)) {
      continue;
    }

    const passwordHash = await hashPassword(DEV_TRAINER_PASSWORD);
    const id = randomUUID();
    const now = new Date().toISOString();

    database.sqlite.transaction(() => {
      db.insert(trainers)
        .values({
          id,
          email: devTrainer.email,
          password: passwordHash,
          status: 'active',
          admin: devTrainer.admin,
          createdAt: now,
          updatedAt: now
        })
        .run();
      exerciseSeed.add(id, now);
    })();
  }
}

/** Email активных dev-учёток, у которых пароль всё ещё `changeme`, в порядке `DEV_TRAINER_EMAILS`. */
export async function findExposedDevTrainerEmails(database: DatabaseService): Promise<readonly string[]> {
  const rows = await database.db
    .select({ email: trainers.email, password: trainers.password })
    .from(trainers)
    .where(and(inArray(trainers.email, [...DEV_TRAINER_EMAILS]), eq(trainers.status, 'active')));

  const exposed = new Set<string>();
  for (const row of rows) {
    if (await verifyPassword(DEV_TRAINER_PASSWORD, row.password)) {
      exposed.add(row.email);
    }
  }

  return DEV_TRAINER_EMAILS.filter(email => exposed.has(email));
}
