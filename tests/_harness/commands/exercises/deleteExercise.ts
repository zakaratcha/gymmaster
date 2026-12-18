import { exercisesClient } from '../../../../src/services/exercises/exercises.client';
import type { DeleteExerciseResponse } from '../../../../src/services/exercises/exercises.models';
import { requestAsAdmin, requestAsTrainer, requestWithoutAuth } from '../requestAs';

export async function deleteExercise(id: string): Promise<DeleteExerciseResponse> {
  return await requestAsAdmin(exercisesClient.delete, id);
}

export async function deleteExerciseForTrainer(id: string): Promise<DeleteExerciseResponse> {
  return await requestAsTrainer(exercisesClient.delete, id);
}

export async function deleteExerciseWithoutAuth(id: string): Promise<DeleteExerciseResponse> {
  return await requestWithoutAuth(exercisesClient.delete, id);
}
