import { eq, inArray } from 'drizzle-orm';

import { sessions, trainers } from '../../../../src/server/db/schema';
import { requireScenarioTrainer } from '../admin/scenarioTrainer';
import { harnessDatabase } from '../trainersContext/trainersContext';

const EXPIRED_AGO_MS = 60 * 1000;

/** Переносит срок всех сессий учётки сценария в прошлое прямо в БД: сессия остаётся, но истекла. */
export async function expireScenarioTrainerSessions(): Promise<void> {
  const { email } = requireScenarioTrainer();
  const { db } = await harnessDatabase();
  const trainer = db.select({ id: trainers.id }).from(trainers).where(eq(trainers.email, email));
  const updated = db
    .update(sessions)
    .set({ expiresAt: new Date(Date.now() - EXPIRED_AGO_MS).toISOString() })
    .where(inArray(sessions.trainerId, trainer))
    .run();
  if (updated.changes === 0) {
    throw new Error(`У учётки ${email} нет сессий`);
  }
}
