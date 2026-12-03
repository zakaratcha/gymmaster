import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';

import { hashPassword, verifyPassword } from '../auth/password.ts';
import { buildExerciseSeedRows } from '../exercises/exerciseSeed.ts';
import { getDb, getSqlite } from './client.ts';
import { exercises, trainers } from './schema.ts';

/** Dev-only пароль dev-учёток (ADMIN-BOOT-001): опубликован в README. */
export const DEV_TRAINER_PASSWORD = 'changeme';

const DEV_TRAINERS = [
  { email: 'first-admin@local', admin: 1 },
  { email: 'second-trainer@local', admin: 0 }
] as const;

export const DEV_TRAINER_EMAILS: readonly string[] = DEV_TRAINERS.map(trainer => trainer.email);

async function devTrainerExists(email: string): Promise<boolean> {
  const rows = await getDb().select({ id: trainers.id }).from(trainers).where(eq(trainers.email, email)).limit(1);
  return rows.length > 0;
}

/** Создаёт отсутствующие dev-учётки со стартовым справочником; существующие не меняет. Только для dev-сервера. */
export async function seedDevTrainers(): Promise<void> {
  const db = getDb();

  for (const devTrainer of DEV_TRAINERS) {
    if (await devTrainerExists(devTrainer.email)) {
      continue;
    }

    const passwordHash = await hashPassword(DEV_TRAINER_PASSWORD);
    const id = randomUUID();
    const now = new Date().toISOString();

    getSqlite().transaction(() => {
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
      db.insert(exercises).values(buildExerciseSeedRows(id, now)).run();
    })();
  }
}

/** Email активных dev-учёток, у которых пароль всё ещё `changeme`, в порядке `DEV_TRAINER_EMAILS`. */
export async function findExposedDevTrainerEmails(): Promise<readonly string[]> {
  const rows = await getDb()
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
