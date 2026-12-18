import { ApiError } from '../api/api.models';
import { readRejectionMessage } from '../api/api.utils';
import type { Measure } from './exerciseMeasures.models.ts';
import { exercisesClient } from './exercises.client';
import type {
  CreateExerciseRequest,
  DeleteExerciseResponse,
  Exercise,
  UpdateExerciseRequest
} from './exercises.models.ts';

export async function listExercises(includeArchived = false): Promise<readonly Exercise[]> {
  const response = await exercisesClient.list(includeArchived);
  return response.exercises;
}

export async function listCustomTags(): Promise<readonly string[]> {
  const response = await exercisesClient.listCustomTags();
  return response.customTags;
}

export async function listCustomMeasures(): Promise<readonly Measure[]> {
  const response = await exercisesClient.listCustomMeasures();
  return response.customMeasures;
}

/** Удаляет свою меру тренера; отсутствующая считается удалённой. Возвращает причину, если мера осталась. */
export async function deleteCustomMeasure(id: string): Promise<string | undefined> {
  try {
    await exercisesClient.deleteCustomMeasure(id);
    return undefined;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return undefined;
    }

    return readRejectionMessage(error) ?? 'Не удалось удалить меру';
  }
}

export async function createExercise(payload: CreateExerciseRequest): Promise<Exercise> {
  const response = await exercisesClient.create(payload);
  return response.exercise;
}

export async function getExerciseById(id: string): Promise<Exercise> {
  const response = await exercisesClient.getById(id);
  return response.exercise;
}

export async function updateExercise(id: string, payload: UpdateExerciseRequest): Promise<Exercise> {
  const response = await exercisesClient.update(id, payload);
  return response.exercise;
}

export async function deleteExercise(id: string): Promise<DeleteExerciseResponse> {
  return await exercisesClient.delete(id);
}
