import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { ApiError } from '../../../src/services/api/api.models';
import type {
  CreateExerciseRequest,
  Exercise,
  UpdateExerciseRequest
} from '../../../src/services/exercises/exercises.models';
import {
  createScenarioTrainerExercise,
  createSecondScenarioTrainerExercise,
  deleteScenarioTrainerExercise,
  listScenarioTrainerCustomTags,
  listScenarioTrainerExercises,
  updateScenarioTrainerExercise
} from '../commands/admin/trainers';
import { listCustomTagsWithoutAuth } from '../commands/exercises/listCustomTags';
import { parseTagList, parseTagsTable } from '../utils/exerciseTags';
import type { ApiWorld } from '../world.api';

function pickTags({
  muscleGroups,
  equipment,
  customTags
}: Exercise): Pick<Exercise, 'customTags' | 'equipment' | 'muscleGroups'> {
  return { muscleGroups, equipment, customTags };
}

/** Тело запроса из таблицы тегов: неверные коды тоже уходят в API как есть. */
function toCreatePayload(name: string, table: DataTable): CreateExerciseRequest {
  return { name, ...parseTagsTable(table) } as CreateExerciseRequest;
}

async function findScenarioExercise(name: string): Promise<Exercise> {
  const exercises = await listScenarioTrainerExercises(true);
  const exercise = exercises.find(item => item.name === name);
  if (exercise === undefined) {
    throw new Error(`Нет упражнения «${name}» у учётки сценария`);
  }

  return exercise;
}

async function recordExercise(this: ApiWorld, request: () => Promise<Exercise>): Promise<void> {
  this.exercise = undefined;
  this.lastError = undefined;
  try {
    this.exercise = await request();
  } catch (error) {
    if (!(error instanceof ApiError)) {
      throw error;
    }
    this.lastError = error;
  }
}

Given('у созданного тренера есть упражнение {string} с тегами:', async function (name: string, table: DataTable) {
  await createScenarioTrainerExercise(toCreatePayload(name, table));
});

Given(
  'у созданного тренера есть архивное упражнение {string} с тегами:',
  async function (name: string, table: DataTable) {
    const { id } = await createScenarioTrainerExercise(toCreatePayload(name, table));
    await updateScenarioTrainerExercise(id, { archived: true });
  }
);

Given('у второй учётки сценария есть упражнение {string} с тегами:', async function (name: string, table: DataTable) {
  await createSecondScenarioTrainerExercise(toCreatePayload(name, table));
});

When('созданный тренер создаёт упражнение через API с телом JSON:', async function (this: ApiWorld, json: string) {
  await recordExercise.call(this, () => createScenarioTrainerExercise(JSON.parse(json) as CreateExerciseRequest));
});

When(
  'созданный тренер обновляет упражнение {string} через API с телом JSON:',
  async function (this: ApiWorld, name: string, json: string) {
    const { id } = await findScenarioExercise(name);
    await recordExercise.call(this, () => updateScenarioTrainerExercise(id, JSON.parse(json) as UpdateExerciseRequest));
  }
);

When('созданный тренер удаляет упражнение {string} через API', async function (this: ApiWorld, name: string) {
  const { id } = await findScenarioExercise(name);
  this.deleteExerciseResponse = await deleteScenarioTrainerExercise(id);
});

When('созданный тренер запрашивает список своих тегов через API', async function (this: ApiWorld) {
  this.customTags = await listScenarioTrainerCustomTags();
});

When('список своих тегов запрашивается через API без авторизации', async function (this: ApiWorld) {
  this.lastError = undefined;
  try {
    const response = await listCustomTagsWithoutAuth();
    this.customTags = response.customTags;
  } catch (error) {
    if (!(error instanceof ApiError)) {
      throw error;
    }
    this.lastError = error;
  }
});

Then('у упражнения в ответе API теги:', function (this: ApiWorld, table: DataTable) {
  expect(this.lastError).toBeUndefined();
  if (this.exercise === undefined) {
    throw new Error('Нет упражнения в ответе API');
  }
  expect(pickTags(this.exercise)).toEqual(parseTagsTable(table));
});

Then('у упражнения в ответе API нет тегов', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.exercise).toMatchObject({ muscleGroups: [], equipment: [], customTags: [] });
});

Then('в списке через API у упражнения {string} теги:', function (this: ApiWorld, name: string, table: DataTable) {
  const exercise = this.exercises?.find(item => item.name === name);
  if (exercise === undefined) {
    throw new Error(`В списке упражнений нет «${name}»`);
  }
  expect(pickTags(exercise)).toEqual(parseTagsTable(table));
});

Then('в списке через API у упражнения {string} нет тегов', function (this: ApiWorld, name: string) {
  expect(this.exercises?.find(item => item.name === name)).toMatchObject({
    muscleGroups: [],
    equipment: [],
    customTags: []
  });
});

Then('у созданного тренера через API упражнение {string} с тегами:', async function (name: string, table: DataTable) {
  expect(pickTags(await findScenarioExercise(name))).toEqual(parseTagsTable(table));
});

Then('у созданного тренера через API нет ни одного упражнения', async function () {
  expect(await listScenarioTrainerExercises(true)).toEqual([]);
});

Then('список своих тегов через API:', function (this: ApiWorld, table: DataTable) {
  expect(this.customTags).toEqual(table.raw().flat());
});

Then('список своих тегов через API пуст', function (this: ApiWorld) {
  expect(this.customTags).toEqual([]);
});

// Таблица — весь список: «упражнение | muscleGroups | equipment»; своих тегов нет ни у одного.
Then('список упражнений через API целиком с тегами и без своих тегов:', function (this: ApiWorld, table: DataTable) {
  expect(this.lastError).toBeUndefined();
  const expected = new Map(
    table.hashes().map(row => [
      row.упражнение,
      {
        muscleGroups: parseTagList(row.muscleGroups ?? ''),
        equipment: parseTagList(row.equipment ?? ''),
        customTags: []
      }
    ])
  );
  const actual = new Map(this.exercises?.map(exercise => [exercise.name, pickTags(exercise)]));
  expect(this.exercises).toHaveLength(expected.size);
  expect(Object.fromEntries(actual)).toEqual(Object.fromEntries(expected));
});
