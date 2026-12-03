import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { UpdateExerciseRequest } from '../../../src/services/exercises/exercises.models';
import {
  createScenarioTrainerClient,
  createScenarioTrainerExercise,
  listScenarioTrainerExercises,
  updateScenarioTrainerExercise
} from '../commands/admin/trainers';
import type { ApiWorld } from '../world.api';

async function updateScenarioExerciseByName(
  name: string,
  payload: UpdateExerciseRequest
): ReturnType<typeof updateScenarioTrainerExercise> {
  const exercises = await listScenarioTrainerExercises(true);
  const exercise = exercises.find(item => item.name === name);
  if (exercise === undefined) {
    throw new Error(`Нет упражнения «${name}» у учётки сценария`);
  }

  return await updateScenarioTrainerExercise(exercise.id, payload);
}

Given('у созданного тренера есть упражнение {string}', async function (name: string) {
  await createScenarioTrainerExercise({ name });
});

Given('у созданного тренера есть архивное упражнение {string}', async function (name: string) {
  const exercise = await createScenarioTrainerExercise({ name });
  await updateScenarioTrainerExercise(exercise.id, { archived: true });
});

Given('у созданного тренера есть клиент {string}', async function (name: string) {
  await createScenarioTrainerClient({ name });
});

When('созданный тренер архивирует упражнение {string} через API', async function (this: ApiWorld, name: string) {
  this.exercise = await updateScenarioExerciseByName(name, { archived: true });
});

When('созданный тренер снимает архивацию упражнения {string} через API', async function (this: ApiWorld, name: string) {
  this.exercise = await updateScenarioExerciseByName(name, { archived: false });
});

Then('список упражнений созданного тренера содержит упражнение {string}', function (this: ApiWorld, name: string) {
  expect(this.lastError).toBeUndefined();
  expect(this.exercises?.map(exercise => exercise.name)).toContain(name);
});

Then('упражнение после снятия архивации через API без поля archivedAt', function (this: ApiWorld) {
  expect(this.exercise).toBeDefined();
  expect(this.exercise).not.toHaveProperty('archivedAt');
});
