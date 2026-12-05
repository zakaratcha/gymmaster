import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import {
  createLegacySetsDatabase,
  insertLegacyExercise,
  readLegacyExercises,
  requireLegacyDatabase,
  startOnLegacyDatabase
} from '../commands/productionServer/legacySetsDatabase';
import { prepareProductionServer } from '../commands/productionServer/productionServer';
import type { ApiWorld } from '../world.api';

Given('база создана сервером до приведения названий', async function (this: ApiWorld) {
  this.productionServer ??= await prepareProductionServer();
  this.legacySetsDatabase = await createLegacySetsDatabase(this.productionServer);
});

Given('в ней у тренера есть упражнение {string}', function (this: ApiWorld, name: string) {
  const { server, legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
  insertLegacyExercise(server, legacy, name);
});

When(
  'сервер запускается на этой базе и тренер запрашивает список упражнений через API',
  async function (this: ApiWorld) {
    const { server, legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
    await startOnLegacyDatabase(server);
    const response = await readLegacyExercises(server, legacy);
    this.exercises = response.exercises;
  }
);

Then('упражнение завершённой тренировки из базы называется {string}', function (this: ApiWorld, name: string) {
  const exercises = this.legacySetsResponses?.completed?.workoutSession.exercises;
  expect(exercises?.map(exercise => exercise.exerciseName)).toEqual([name]);
});
