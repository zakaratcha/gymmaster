import type { Measure, NewMeasure } from '../../../../src/services/exercises/exerciseMeasures.models';
import { exercisesClient } from '../../../../src/services/exercises/exercises.client';
import type { CreateExerciseRequest } from '../../../../src/services/exercises/exercises.models';
import { ensureScenarioTrainerSession, ensureSecondScenarioTrainerSession } from '../admin/trainers';
import { requestAsTrainer, requestWithEmailSession, requestWithoutAuth } from '../requestAs';
import { createExerciseForTrainer } from './createExercise';
import { deleteExerciseForTrainer } from './deleteExercise';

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

/** Заводит роли «Тренер» свою меру, которая не стоит ни в одном упражнении, и возвращает её id. */
export async function createUnusedCustomMeasureForTrainer(measure: NewMeasure): Promise<string> {
  const exercise = await createExerciseForTrainer({ name: 'Упражнение для своей меры', measures: [measure] });
  await deleteExerciseForTrainer(exercise.id);
  const { customMeasures } = await requestAsTrainer(exercisesClient.listCustomMeasures);
  const created = customMeasures.find(item => item.name === measure.name);
  if (created === undefined) {
    throw new Error(`Нет своей меры «${measure.name}» у роли «Тренер»`);
  }

  return created.id;
}

export async function listCustomMeasuresWithoutAuth(): Promise<readonly Measure[]> {
  const response = await requestWithoutAuth(exercisesClient.listCustomMeasures);
  return response.customMeasures;
}

export async function deleteCustomMeasureWithoutAuth(id: string): Promise<void> {
  await requestWithoutAuth(exercisesClient.deleteCustomMeasure, id);
}
