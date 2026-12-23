import { and, eq, inArray, like } from 'drizzle-orm';

import { exercises, trainers } from '../../../../src/server/db/schema';
import { requireScenarioTrainer } from '../admin/scenarioTrainer';
import { SCENARIO_EMAIL_DOMAIN } from '../scenarioAccounts/scenarioAccountsDb';
import { harnessDatabase } from '../trainersContext/trainersContext';

/**
 * Удаляет все упражнения учётки сценария, в том числе стартовый набор, прямо в БД:
 * подготовка данных одним запросом вместо удаления через API по одному. Сценарии сверяют весь список целиком.
 * Упражнения учётки без маркера сценария в email не удаляются.
 */
export async function deleteScenarioTrainerExercises(): Promise<void> {
  const { id } = requireScenarioTrainer();
  if (id === undefined) {
    throw new Error('У учётки сценария нет id');
  }

  const { db } = await harnessDatabase();
  const markedTrainer = db
    .select({ id: trainers.id })
    .from(trainers)
    .where(and(eq(trainers.id, id), like(trainers.email, `%${SCENARIO_EMAIL_DOMAIN}`)));
  db.delete(exercises)
    .where(and(eq(exercises.trainerId, id), inArray(exercises.trainerId, markedTrainer)))
    .run();
}
