import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { ApiError } from '../../../src/services/api/api.models';
import type { Exercise } from '../../../src/services/exercises/exercises.models';
import {
  createScenarioTrainerExercise,
  createSecondScenarioTrainerExercise,
  listScenarioTrainerClients,
  listScenarioTrainerExercises,
  listScenarioTrainerPlans,
  updateScenarioTrainerExercise
} from '../commands/admin/trainers';
import {
  createUnusedCustomMeasure,
  deleteCustomMeasureWithoutAuth,
  deleteScenarioTrainerCustomMeasure,
  findScenarioCustomMeasure,
  listCustomMeasuresWithoutAuth,
  listScenarioCustomMeasures
} from '../commands/exercises/customMeasures';
import { readApiErrorMessage, toApiError } from '../utils/apiError';
import { expectMeasures, parseMeasuresTable } from '../utils/exerciseMeasures';
import type { ApiWorld } from '../world.api';

async function findScenarioExercise(name: string): Promise<Exercise> {
  const exercises = await listScenarioTrainerExercises(true);
  const exercise = exercises.find(item => item.name === name);
  if (exercise === undefined) {
    throw new Error(`Нет упражнения «${name}» у учётки сценария`);
  }

  return exercise;
}

function findListedExercise(this: ApiWorld, name: string): Exercise {
  const exercise = this.exercises?.find(item => item.name === name);
  if (exercise === undefined) {
    throw new Error(`В списке упражнений нет «${name}»`);
  }

  return exercise;
}

async function recordError(this: ApiWorld, request: () => Promise<void>): Promise<void> {
  this.lastError = undefined;
  try {
    await request();
  } catch (error) {
    this.lastError = toApiError(error);
  }
}

Given('у созданного тренера есть упражнение {string} с мерами:', async function (name: string, table: DataTable) {
  const measures = parseMeasuresTable(table, await listScenarioCustomMeasures('created'));
  await createScenarioTrainerExercise({ name, measures });
});

// Архивируется правкой: удаление неиспользуемого упражнения стёрло бы его насовсем.
Given(
  'у созданного тренера есть архивное упражнение {string} с мерами:',
  async function (name: string, table: DataTable) {
    const measures = parseMeasuresTable(table, await listScenarioCustomMeasures('created'));
    const { id } = await createScenarioTrainerExercise({ name, measures });
    await updateScenarioTrainerExercise(id, { archived: true });
  }
);

Given('у второй учётки сценария есть упражнение {string} с мерами:', async function (name: string, table: DataTable) {
  const measures = parseMeasuresTable(table, await listScenarioCustomMeasures('second'));
  await createSecondScenarioTrainerExercise({ name, measures });
});

Given('у созданного тренера есть свои меры, которых нет в упражнениях:', async function (table: DataTable) {
  await createUnusedCustomMeasure('created', parseMeasuresTable(table, []));
});

Given('у второй учётки сценария есть свои меры, которых нет в упражнениях:', async function (table: DataTable) {
  await createUnusedCustomMeasure('second', parseMeasuresTable(table, []));
});

When(
  'созданный тренер создаёт через API упражнение {string} с имеющейся своей мерой {string}',
  async function (this: ApiWorld, name: string, measureName: string) {
    const { id } = await findScenarioCustomMeasure('created', measureName);
    await recordError.call(this, async () => {
      this.exercise = await createScenarioTrainerExercise({ name, measures: [{ id }] });
    });
  }
);

When(
  'созданный тренер создаёт через API упражнение {string} с мерой {string} второй учётки',
  async function (this: ApiWorld, name: string, measureName: string) {
    const { id } = await findScenarioCustomMeasure('second', measureName);
    await recordError.call(this, async () => {
      this.exercise = await createScenarioTrainerExercise({ name, measures: [{ id }] });
    });
  }
);

When('созданный тренер запрашивает список своих мер через API', async function (this: ApiWorld) {
  this.customMeasures = await listScenarioCustomMeasures('created');
});

When('список своих мер запрашивается через API без авторизации', async function (this: ApiWorld) {
  await recordError.call(this, async () => {
    this.customMeasures = await listCustomMeasuresWithoutAuth();
  });
});

When('созданный тренер удаляет свою меру {string} через API', async function (this: ApiWorld, name: string) {
  const { id } = await findScenarioCustomMeasure('created', name);
  await recordError.call(this, () => deleteScenarioTrainerCustomMeasure(id));
});

When('созданный тренер удаляет меру {string} второй учётки через API', async function (this: ApiWorld, name: string) {
  const { id } = await findScenarioCustomMeasure('second', name);
  await recordError.call(this, () => deleteScenarioTrainerCustomMeasure(id));
});

When('созданный тренер удаляет меру с id {string} через API', async function (this: ApiWorld, id: string) {
  await recordError.call(this, () => deleteScenarioTrainerCustomMeasure(id));
});

When(
  'удаление своей меры {string} созданного тренера запрашивается через API без авторизации',
  async function (this: ApiWorld, name: string) {
    const { id } = await findScenarioCustomMeasure('created', name);
    await recordError.call(this, () => deleteCustomMeasureWithoutAuth(id));
  }
);

When(
  'созданный тренер запрашивает через API единственный план клиента {string}',
  async function (this: ApiWorld, clientName: string) {
    const clients = await listScenarioTrainerClients();
    const client = clients.find(item => item.name === clientName);
    if (client === undefined) {
      throw new Error(`Нет клиента «${clientName}» у учётки сценария`);
    }

    const plans = await listScenarioTrainerPlans(client.id);
    expect(plans).toHaveLength(1);
    this.plan = plans[0];
  }
);

Then('у упражнения в ответе API меры:', function (this: ApiWorld, table: DataTable) {
  expect(this.lastError).toBeUndefined();
  expectMeasures(this.exercise?.measures, table);
});

Then('в ответе API на удаление у архивного упражнения меры:', function (this: ApiWorld, table: DataTable) {
  const response = this.deleteExerciseResponse;
  expectMeasures(response?.result === 'archived' ? response.exercise.measures : undefined, table);
});

Then('в списке через API у упражнения {string} меры:', function (this: ApiWorld, name: string, table: DataTable) {
  expectMeasures(findListedExercise.call(this, name).measures, table);
});

Then('у созданного тренера через API упражнение {string} с мерами:', async function (name: string, table: DataTable) {
  const { measures } = await findScenarioExercise(name);
  expectMeasures(measures, table);
});

Then(
  'у созданного тренера через API своя мера {string} одна на упражнения {string} и {string}',
  async function (measureName: string, firstName: string, secondName: string) {
    const { id } = await findScenarioCustomMeasure('created', measureName);
    for (const name of [firstName, secondName]) {
      const { measures } = await findScenarioExercise(name);
      expect(measures.map(measure => measure.id)).toContain(id);
    }
  }
);

Then(
  'API возвращает ошибку 400 о неизвестной мере {string} второй учётки',
  async function (this: ApiWorld, name: string) {
    const { id } = await findScenarioCustomMeasure('second', name);
    expect(this.lastError).toBeInstanceOf(ApiError);
    expect(this.lastError?.status).toBe(400);
    expect(readApiErrorMessage(this.lastError?.body)).toBe(`Неизвестная мера: ${id}`);
  }
);

Then('список своих мер через API:', function (this: ApiWorld, table: DataTable) {
  expectMeasures(this.customMeasures, table);
});

Then('список своих мер через API пуст', function (this: ApiWorld) {
  expect(this.customMeasures).toEqual([]);
});

Then('у созданного тренера через API свои меры:', async function (table: DataTable) {
  expectMeasures(await listScenarioCustomMeasures('created'), table);
});

Then('у созданного тренера через API нет своих мер', async function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(await listScenarioCustomMeasures('created')).toEqual([]);
});

Then('у второй учётки сценария через API свои меры:', async function (table: DataTable) {
  expectMeasures(await listScenarioCustomMeasures('second'), table);
});

// Таблица — весь список: «упражнение | меры», меры — коды готовых мер по порядку.
Then('список упражнений через API целиком с готовыми мерами:', function (this: ApiWorld, table: DataTable) {
  expect(this.lastError).toBeUndefined();
  const actual = this.exercises?.map(({ name, measures }) => [name, measures.map(({ id }) => id).join(', ')]);
  expect(actual).toHaveLength(table.hashes().length);
  expect(Object.fromEntries(actual ?? [])).toEqual(
    Object.fromEntries(table.hashes().map(row => [row.упражнение, row.меры]))
  );
});
