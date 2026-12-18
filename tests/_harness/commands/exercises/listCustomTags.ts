import { exercisesClient } from '../../../../src/services/exercises/exercises.client';
import type { CustomTagsResponse } from '../../../../src/services/exercises/exercises.models';
import { requestWithoutAuth } from '../requestAs';

export async function listCustomTagsWithoutAuth(): Promise<CustomTagsResponse> {
  return await requestWithoutAuth(exercisesClient.listCustomTags);
}
