import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { UpdateExerciseRequest } from '../../../src/services/exercises/exercises.models';
import {
  archiveScenarioTrainerExercises,
  createScenarioTrainerClient,
  createScenarioTrainerExercise,
  createScenarioTrainerPlan,
  listScenarioTrainerClients,
  listScenarioTrainerExercises,
  updateScenarioTrainerExercise
} from '../commands/admin/trainers';
import { parsePlanText } from '../utils/planText';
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

Given('все упражнения созданного тренера архивированы через API', async function () {
  await archiveScenarioTrainerExercises();
});

Given(
  'у созданного тренера есть упражнение {string} с заметкой {string}',
  async function (name: string, notes: string) {
    await createScenarioTrainerExercise({ name, notes });
  }
);

Given(
  'у созданного тренера есть план {string} клиента {string} с упражнениями {string}',
  async function (splitTag: string, clientName: string, planText: string) {
    const clients = await listScenarioTrainerClients();
    const client = clients.find(item => item.name === clientName);
    if (client === undefined) {
      throw new Error(`Нет клиента «${clientName}» у учётки сценария`);
    }

    const catalog = await listScenarioTrainerExercises();
    const exercises = parsePlanText(planText).map(({ name, sets }) => {
      const exercise = catalog.find(item => item.name === name);
      if (exercise === undefined) {
        throw new Error(`Нет рабочего упражнения «${name}» у учётки сценария`);
      }

      return { exerciseId: exercise.id, sets };
    });
    await createScenarioTrainerPlan(client.id, { plannedDate: '2099-12-31', splitTag, exercises });
  }
);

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
