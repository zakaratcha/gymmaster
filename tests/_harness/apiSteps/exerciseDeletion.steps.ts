import { Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { ApiError } from '../../../src/services/api/api.models';
import type { DeleteExerciseResponse, Exercise } from '../../../src/services/exercises/exercises.models';
import {
  deleteExercise,
  deleteExerciseForTrainer,
  deleteExerciseWithoutAuth
} from '../commands/exercises/deleteExercise';
import { listExercisesAsAdmin } from '../commands/exercises/listExercises';
import { parsePlanText } from '../utils/planText';
import { formatSet } from '../utils/setValues';
import type { ApiWorld } from '../world.api';

const MISSING_EXERCISE_ID = '00000000-0000-0000-0000-000000000000';

function requireExercise(this: ApiWorld): Exercise {
  if (this.exercise === undefined) {
    throw new Error('Нет созданного упражнения');
  }

  return this.exercise;
}

/** Само упражнение в мире не меняется: проверки сравнивают ответ с тем, что было до удаления. */
async function recordDeletion(this: ApiWorld, remove: () => Promise<DeleteExerciseResponse>): Promise<void> {
  this.deleteExerciseResponse = undefined;
  this.lastError = undefined;
  try {
    this.deleteExerciseResponse = await remove();
  } catch (error) {
    if (!(error instanceof ApiError)) {
      throw error;
    }
    this.lastError = error;
  }
}

function requireArchivedExercise(this: ApiWorld): Exercise {
  expect(this.lastError).toBeUndefined();
  if (this.deleteExerciseResponse?.result !== 'archived') {
    throw new Error(`Упражнение не перенесено в архив: ${JSON.stringify(this.deleteExerciseResponse)}`);
  }

  return this.deleteExerciseResponse.exercise;
}

function requireListedExercise(this: ApiWorld, name: string): Exercise {
  const exercise = this.exercises?.find(item => item.name === name);
  if (exercise === undefined) {
    throw new Error(`В списке упражнений нет «${name}»`);
  }

  return exercise;
}

async function readExerciseNames(includeArchived: boolean): Promise<readonly string[]> {
  const response = await listExercisesAsAdmin(includeArchived);
  return response.exercises.map(exercise => exercise.name);
}

When('я удаляю созданное упражнение через API', async function (this: ApiWorld) {
  const { id } = requireExercise.call(this);
  await recordDeletion.call(this, () => deleteExercise(id));
});

When('я удаляю созданное упражнение через API от имени другого тренера', async function (this: ApiWorld) {
  const { id } = requireExercise.call(this);
  await recordDeletion.call(this, () => deleteExerciseForTrainer(id));
});

When('я удаляю созданное упражнение через API без авторизации', async function (this: ApiWorld) {
  const { id } = requireExercise.call(this);
  await recordDeletion.call(this, () => deleteExerciseWithoutAuth(id));
});

When('я удаляю несуществующее упражнение через API', async function (this: ApiWorld) {
  await recordDeletion.call(this, () => deleteExercise(MISSING_EXERCISE_ID));
});

Then('упражнение через API удалено насовсем', function (this: ApiWorld) {
  expect(this.deleteExerciseResponse).toEqual({ result: 'deleted' });
});

Then('упражнение через API перенесено в архив', function (this: ApiWorld) {
  const archived = requireArchivedExercise.call(this);
  expect(archived).toMatchObject({ id: requireExercise.call(this).id, used: true });
  expect(archived.archivedAt).toEqual(expect.any(String));
});

Then('дата архивации упражнения в ответе на удаление та же, что до удаления', function (this: ApiWorld) {
  const { archivedAt } = requireExercise.call(this);
  expect(archivedAt).toEqual(expect.any(String));
  expect(requireArchivedExercise.call(this).archivedAt).toBe(archivedAt);
});

Then('созданное упражнение через API используется', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(requireExercise.call(this).used).toBe(true);
});

Then('созданное упражнение через API не используется', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(requireExercise.call(this).used).toBe(false);
});

Then('в списке через API упражнение {string} используется', function (this: ApiWorld, name: string) {
  expect(requireListedExercise.call(this, name).used).toBe(true);
});

Then('в списке через API упражнение {string} не используется', function (this: ApiWorld, name: string) {
  expect(requireListedExercise.call(this, name).used).toBe(false);
});

Then('рабочий список упражнений через API содержит упражнение {string}', async function (name: string) {
  expect(await readExerciseNames(false)).toContain(name);
});

Then('рабочий список упражнений через API не содержит упражнение {string}', async function (name: string) {
  expect(await readExerciseNames(false)).not.toContain(name);
});

Then('список упражнений с архивными через API содержит упражнение {string}', async function (name: string) {
  expect(await readExerciseNames(true)).toContain(name);
});

Then('список упражнений с архивными через API не содержит упражнение {string}', async function (name: string) {
  expect(await readExerciseNames(true)).not.toContain(name);
});

Then('упражнения созданного плана через API — {string}', function (this: ApiWorld, planText: string) {
  expect(this.lastError).toBeUndefined();
  expect(
    this.plan?.exercises.map(({ exerciseName, sets }) => ({
      name: exerciseName,
      sets: sets.map(set => formatSet(set))
    }))
  ).toEqual(
    parsePlanText(planText).map(({ name, sets }) => ({
      name,
      sets: sets.map(({ reps, weightKg }) => `${String(reps)}×${String(weightKg)}`)
    }))
  );
});
