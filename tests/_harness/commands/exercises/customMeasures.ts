import type { Measure } from '../../../../src/services/exercises/exerciseMeasures.models';
import { exercisesClient } from '../../../../src/services/exercises/exercises.client';
import type { CreateExerciseRequest } from '../../../../src/services/exercises/exercises.models';
import { ensureScenarioTrainerSession, ensureSecondScenarioTrainerSession } from '../admin/trainers';
import { requestWithEmailSession, requestWithoutAuth } from '../requestAs';

/** Учётка сценария: созданный тренер или вторая учётка. */
export type MeasureOwner = 'created' | 'second';

async function ensureOwnerSession(owner: MeasureOwner): Promise<string> {
  return await (owner === 'created' ? ensureScenarioTrainerSession() : ensureSecondScenarioTrainerSession());
}

export async function listScenarioCustomMeasures(owner: MeasureOwner): Promise<readonly Measure[]> {
  const response = await requestWithEmailSession(await ensureOwnerSession(owner), exercisesClient.listCustomMeasures);
  return response.customMeasures;
}

export async function findScenarioCustomMeasure(owner: MeasureOwner, name: string): Promise<Measure> {
  const measures = await listScenarioCustomMeasures(owner);
  const measure = measures.find(item => item.name === name);
  if (measure === undefined) {
    throw new Error(`Нет своей меры «${name}» у учётки сценария`);
  }

  return measure;
}

export async function deleteScenarioTrainerCustomMeasure(id: string): Promise<void> {
  await requestWithEmailSession(await ensureOwnerSession('created'), exercisesClient.deleteCustomMeasure, id);
}

/** Заводит свою меру, которая не стоит ни в одном упражнении: упражнение с ней сразу удаляется насовсем. */
export async function createUnusedCustomMeasure(
  owner: MeasureOwner,
  measures: NonNullable<CreateExerciseRequest['measures']>
): Promise<void> {
  const email = await ensureOwnerSession(owner);
  const payload: CreateExerciseRequest = { name: 'Упражнение для своей меры', measures };
  const { exercise } = await requestWithEmailSession(email, exercisesClient.create, payload);
  await requestWithEmailSession(email, exercisesClient.delete, exercise.id);
}

export async function listCustomMeasuresWithoutAuth(): Promise<readonly Measure[]> {
  const response = await requestWithoutAuth(exercisesClient.listCustomMeasures);
  return response.customMeasures;
}

export async function deleteCustomMeasureWithoutAuth(id: string): Promise<void> {
  await requestWithoutAuth(exercisesClient.deleteCustomMeasure, id);
}
