import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { CreateExerciseRequest, UpdateExerciseRequest } from '../../../src/services/exercises/exercises.models';
import {
  createLegacySetsDatabase,
  insertLegacyArchivedExercise,
  loginLegacyTrainer,
  requireLegacyDatabase,
  startOnLegacyDatabase
} from '../commands/productionServer/legacySetsDatabase';
import {
  createProductionExercise,
  listProductionExercises,
  updateProductionExercise
} from '../commands/productionServer/productionExercises';
import { prepareProductionServer, restartProductionServer } from '../commands/productionServer/productionServer';
import type { ApiWorld } from '../world.api';

async function listLegacyTrainerExercises(this: ApiWorld): Promise<void> {
  const { server, legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
  this.exercises = await listProductionExercises(server, await loginLegacyTrainer(server, legacy));
}

Given('база создана сервером до появления тегов упражнений', async function (this: ApiWorld) {
  this.productionServer ??= await prepareProductionServer();
  this.legacySetsDatabase = await createLegacySetsDatabase(this.productionServer);
});

Given('в ней у тренера есть архивное упражнение {string}', function (this: ApiWorld, name: string) {
  const { server, legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
  insertLegacyArchivedExercise(server, legacy, name);
});

Given('сервер запущен на этой базе', async function (this: ApiWorld) {
  const { server } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
  await startOnLegacyDatabase(server);
});

Given(
  'тренер базы обновил упражнение {string} через API с телом JSON:',
  async function (this: ApiWorld, name: string, json: string) {
    const { server, legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
    const cookie = await loginLegacyTrainer(server, legacy);
    const exercises = await listProductionExercises(server, cookie);
    const exercise = exercises.find(item => item.name === name);
    if (exercise === undefined) {
      throw new Error(`Нет упражнения «${name}» у тренера базы`);
    }
    await updateProductionExercise(server, cookie, exercise.id, JSON.parse(json) as UpdateExerciseRequest);
  }
);

Given('тренер базы создал упражнение через API с телом JSON:', async function (this: ApiWorld, json: string) {
  const { server, legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
  const cookie = await loginLegacyTrainer(server, legacy);
  await createProductionExercise(server, cookie, JSON.parse(json) as CreateExerciseRequest);
});

When(
  'сервер запускается на этой базе и тренер запрашивает список упражнений с архивными через API',
  async function (this: ApiWorld) {
    const { server } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
    await startOnLegacyDatabase(server);
    await listLegacyTrainerExercises.call(this);
  }
);

When(
  'сервер перезапускается на этой базе и тренер запрашивает список упражнений через API',
  async function (this: ApiWorld) {
    const { server } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
    const start = await restartProductionServer(server, { GYMMASTER_COOKIE_SECURE: 'false' });
    if (start.status !== 'listening') {
      throw new Error(`Прод-сервер завершился с кодом ${String(start.code)}:\n${server.output.join('\n')}`);
    }
    await listLegacyTrainerExercises.call(this);
  }
);

Then('в списке через API упражнение {string} в архиве', function (this: ApiWorld, name: string) {
  expect(this.exercises?.find(item => item.name === name)?.archivedAt).toEqual(expect.any(String));
});

Then('в списке через API упражнение {string} не в архиве', function (this: ApiWorld, name: string) {
  const exercise = this.exercises?.find(item => item.name === name);
  expect(exercise).toBeDefined();
  expect(exercise).not.toHaveProperty('archivedAt');
});
