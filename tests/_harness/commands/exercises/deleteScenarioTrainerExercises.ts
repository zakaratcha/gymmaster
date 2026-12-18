import { and, eq, inArray, like } from 'drizzle-orm';

import { getDb } from '../../../../src/server/db/client';
import { exercises, trainers } from '../../../../src/server/db/schema';
import { requireScenarioTrainer } from '../admin/scenarioTrainer';
import { SCENARIO_EMAIL_DOMAIN } from '../scenarioAccounts/scenarioAccountsDb';

/**
 * Удаляет все упражнения учётки сценария, в том числе стартовый набор, прямо в БД:
 * подготовка данных одним запросом вместо удаления через API по одному. Сценарии сверяют весь список целиком.
 * Упражнения учётки без маркера сценария в email не удаляются.
 */
export function deleteScenarioTrainerExercises(): void {
  const { id } = requireScenarioTrainer();
  if (id === undefined) {
    throw new Error('У учётки сценария нет id');
  }

  const markedTrainer = getDb()
    .select({ id: trainers.id })
    .from(trainers)
    .where(and(eq(trainers.id, id), like(trainers.email, `%${SCENARIO_EMAIL_DOMAIN}`)));
  getDb()
    .delete(exercises)
    .where(and(eq(exercises.trainerId, id), inArray(exercises.trainerId, markedTrainer)))
    .run();
}
