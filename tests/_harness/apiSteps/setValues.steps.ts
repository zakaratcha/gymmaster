import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { Exercise } from '../../../src/services/exercises/exercises.models';
import { plansClient } from '../../../src/services/plans/plans.client';
import type { PlannedExerciseInput, PlannedWorkout } from '../../../src/services/plans/plans.models';
import type { SetValue } from '../../../src/services/setValues/setValues.models';
import { workoutSessionsClient } from '../../../src/services/workoutSessions/workoutSessions.client';
import type {
  UpdateWorkoutSessionRequest,
  WorkoutSession,
  WorkoutSessionSetStatus,
  WorkoutSessionSetTarget
} from '../../../src/services/workoutSessions/workoutSessions.models';
import {
  listScenarioTrainerClients,
  listScenarioTrainerExercises,
  requestAsScenarioTrainer
} from '../commands/admin/trainers';
import { findScenarioCustomMeasure } from '../commands/exercises/customMeasures';
import { toUpdateWorkoutSessionRequest } from '../commands/workoutSessions/workoutSessions';
import { toApiError } from '../utils/apiError';
import { expectMeasures } from '../utils/exerciseMeasures';
import { formatSetValues, parseExerciseRows, parseSetValues } from '../utils/setValues';
import type { ApiWorld } from '../world.api';

/** Где читать подходы: план, тренировка сценария или последняя завершённая тренировка базы прежней версии. */
type SetsPlace = 'плане' | 'тренировке' | 'последней завершённой тренировке';

type SetsRequest = 'создание плана' | 'обновление плана' | 'сохранение факта';

type ReadExercise = {
  readonly exerciseName: string;
  readonly measures: Exercise['measures'];
  readonly sets: readonly {
    readonly values: readonly SetValue[];
    readonly status?: WorkoutSessionSetStatus;
    readonly target?: WorkoutSessionSetTarget | null;
  }[];
};

const PLAN_FIELDS = { plannedDate: '2099-12-31', splitTag: 'ноги' } as const;

async function readOnlyClientId(): Promise<string> {
  const [client] = await listScenarioTrainerClients();
  if (client === undefined) {
    throw new Error('У созданного тренера нет клиента');
  }

  return client.id;
}

async function findExercise(name: string): Promise<Exercise> {
  const exercises = await listScenarioTrainerExercises(true);
  const exercise = exercises.find(item => item.name === name);
  if (exercise === undefined) {
    throw new Error(`Нет упражнения «${name}» у созданного тренера`);
  }

  return exercise;
}

function requirePlan(this: ApiWorld): PlannedWorkout {
  if (this.plan === undefined) {
    throw new Error('Нет плана созданного тренера');
  }

  return this.plan;
}

function requireSession(this: ApiWorld): WorkoutSession {
  if (this.workoutSession === undefined) {
    throw new Error('Нет тренировки созданного тренера');
  }

  return this.workoutSession;
}

async function recordError(this: ApiWorld, request: () => Promise<void>): Promise<void> {
  this.lastError = undefined;
  try {
    await request();
  } catch (error) {
    this.lastError = toApiError(error);
  }
}

async function createPlan(this: ApiWorld, exercises: readonly PlannedExerciseInput[]): Promise<void> {
  const payload = { ...PLAN_FIELDS, exercises };
  const { plan } = await requestAsScenarioTrainer(plansClient.create, await readOnlyClientId(), payload);
  this.plan = plan;
}

async function createPlanFromTable(this: ApiWorld, table: DataTable): Promise<void> {
  await createPlan.call(this, parseExerciseRows(table.hashes(), await listScenarioTrainerExercises()));
}

async function saveFact(this: ApiWorld, payload: UpdateWorkoutSessionRequest): Promise<void> {
  const { id, clientId } = requireSession.call(this);
  const response = await requestAsScenarioTrainer(workoutSessionsClient.update, clientId, id, payload);
  this.workoutSession = response.workoutSession;
}

async function readSession(this: ApiWorld): Promise<WorkoutSession> {
  const { id, clientId } = requireSession.call(this);
  const response = await requestAsScenarioTrainer(workoutSessionsClient.getById, clientId, id);
  return response.workoutSession;
}

async function readPlan(this: ApiWorld): Promise<PlannedWorkout> {
  const { id, clientId } = requirePlan.call(this);
  const response = await requestAsScenarioTrainer(plansClient.getById, clientId, id);
  return response.plan;
}

function requireReadExercise(this: ApiWorld, place: SetsPlace, name: string): ReadExercise {
  const source = {
    плане: this.plan,
    тренировке: this.workoutSession,
    'последней завершённой тренировке': this.latestCompletedSession
  }[place];
  const exercise: ReadExercise | undefined = source?.exercises.find(item => item.exerciseName === name);
  if (exercise === undefined) {
    throw new Error(`В ${place} нет упражнения «${name}»`);
  }

  return exercise;
}

Given('у созданного тренера есть план с подходами:', createPlanFromTable);

Given('созданный тренер начал через API тренировку с этого плана', async function (this: ApiWorld) {
  const { id, clientId } = requirePlan.call(this);
  const payload = { plannedWorkoutId: id };
  const response = await requestAsScenarioTrainer(workoutSessionsClient.create, clientId, payload);
  this.workoutSession = response.workoutSession;
});

Given('созданный тренер начал через API тренировку без плана', async function (this: ApiWorld) {
  const payload = { splitTag: 'ноги' };
  const response = await requestAsScenarioTrainer(workoutSessionsClient.create, await readOnlyClientId(), payload);
  this.workoutSession = response.workoutSession;
});

Given(
  'созданный тренер завершил через API тренировку без плана с подходами:',
  async function (this: ApiWorld, table: DataTable) {
    const clientId = await readOnlyClientId();
    const exercises = parseExerciseRows(table.hashes(), await listScenarioTrainerExercises());
    const { workoutSession } = await requestAsScenarioTrainer(workoutSessionsClient.create, clientId, {
      splitTag: 'ноги'
    });
    await requestAsScenarioTrainer(workoutSessionsClient.update, clientId, workoutSession.id, { exercises });
    await requestAsScenarioTrainer(workoutSessionsClient.complete, clientId, workoutSession.id);
  }
);

When('созданный тренер создаёт через API план с подходами:', async function (this: ApiWorld, table: DataTable) {
  await recordError.call(this, () => createPlanFromTable.call(this, table));
});

When(
  'созданный тренер создаёт через API план с подходом {string} и мерой {string} второй учётки',
  async function (this: ApiWorld, exerciseName: string, measureName: string) {
    const { id: exerciseId } = await findExercise(exerciseName);
    const { id: measureId } = await findScenarioCustomMeasure('second', measureName);
    await recordError.call(this, () =>
      createPlan.call(this, [{ exerciseId, sets: [{ values: [{ measureId, value: 5 }] }] }])
    );
  }
);

// Подход уходит как есть: сценарии проверяют и отказы.
When(
  'созданный тренер отправляет через API {string} с подходом {string}:',
  async function (this: ApiWorld, request: SetsRequest, exerciseName: string, json: string) {
    const { id: exerciseId } = await findExercise(exerciseName);
    const exercises = [{ exerciseId, sets: [JSON.parse(json) as PlannedExerciseInput['sets'][number]] }];
    await recordError.call(this, async () => {
      switch (request) {
        case 'создание плана': {
          await createPlan.call(this, exercises);
          return;
        }
        case 'обновление плана': {
          const { id, clientId } = requirePlan.call(this);
          await requestAsScenarioTrainer(plansClient.update, clientId, id, { exercises });
          return;
        }
        case 'сохранение факта': {
          await saveFact.call(this, { exercises });
        }
      }
    });
  }
);

When('созданный тренер запрашивает этот план через API', async function (this: ApiWorld) {
  this.plan = await readPlan.call(this);
});

When('созданный тренер запрашивает эту тренировку через API', async function (this: ApiWorld) {
  this.workoutSession = await readSession.call(this);
});

When('созданный тренер завершает эту тренировку через API', async function (this: ApiWorld) {
  const { id, clientId } = requireSession.call(this);
  const response = await requestAsScenarioTrainer(workoutSessionsClient.complete, clientId, id);
  this.workoutSession = response.workoutSession;
});

When(
  'созданный тренер сохраняет через API новый подход {string} со значениями {string}',
  async function (this: ApiWorld, exerciseName: string, valuesText: string) {
    const exercise = await findExercise(exerciseName);
    const sets = [{ values: parseSetValues(valuesText, exercise) }];
    await recordError.call(this, () => saveFact.call(this, { exercises: [{ exerciseId: exercise.id, sets }] }));
  }
);

When(
  'созданный тренер сохраняет через API подход {int} упражнения {string} со значениями {string} в состоянии {string}',
  async function (
    this: ApiWorld,
    setPosition: number,
    exerciseName: string,
    valuesText: string,
    status: WorkoutSessionSetStatus
  ) {
    const values = parseSetValues(valuesText, await findExercise(exerciseName));
    const payload = toUpdateWorkoutSessionRequest(await readSession.call(this), (set, name, position) =>
      name === exerciseName && position === setPosition - 1 ? { ...set, values, status } : set
    );
    await recordError.call(this, () => saveFact.call(this, payload));
  }
);

Then(
  /^подходы "([^"]*)" в (плане|тренировке|последней завершённой тренировке) через API:$/,
  function (this: ApiWorld, exerciseName: string, place: SetsPlace, table: DataTable) {
    expect(this.lastError).toBeUndefined();
    // Сверяются только столбцы таблицы: у подхода плана нет состояния и цели.
    const columns = table.raw()[0] ?? [];
    const actual = requireReadExercise.call(this, place, exerciseName).sets.map(({ values, status, target }) => {
      const row: Readonly<Record<string, string>> = {
        значения: formatSetValues({ values }),
        состояние: status ?? '',
        цель: target === null || target === undefined ? 'нет' : formatSetValues(target)
      };
      return Object.fromEntries(columns.map(column => [column, row[column]]));
    });
    expect(actual).toEqual(table.hashes());
  }
);

Then(
  /^меры "([^"]*)" в (плане|тренировке) через API:$/,
  function (this: ApiWorld, exerciseName: string, place: SetsPlace, table: DataTable) {
    expectMeasures(requireReadExercise.call(this, place, exerciseName).measures, table);
  }
);

Then(
  /^меры значений единственного подхода "([^"]*)" в (плане|тренировке) через API:$/,
  function (this: ApiWorld, exerciseName: string, place: SetsPlace, table: DataTable) {
    const { sets } = requireReadExercise.call(this, place, exerciseName);
    expect(sets).toHaveLength(1);
    expectMeasures(
      sets[0]?.values.map(({ measure }) => measure),
      table
    );
  }
);

Then('план и тренировка созданного тренера через API не изменились', async function (this: ApiWorld) {
  const plan = requirePlan.call(this);
  const { plans } = await requestAsScenarioTrainer(plansClient.list, plan.clientId);
  expect(plans).toEqual([plan]);
  expect(await readSession.call(this)).toEqual(requireSession.call(this));
});

Then(
  'в завершённой тренировке через API у {string} по-прежнему подход {string}',
  async function (this: ApiWorld, exerciseName: string, valuesText: string) {
    const session = await readSession.call(this);
    expect(session.status).toBe('completed');
    const sets = session.exercises.find(item => item.exerciseName === exerciseName)?.sets;
    expect(sets?.map(set => formatSetValues(set))).toEqual([valuesText]);
  }
);

Then(
  'в плане через API у {string} по-прежнему подход {string}',
  async function (this: ApiWorld, exerciseName: string, valuesText: string) {
    const plan = await readPlan.call(this);
    const sets = plan.exercises.find(item => item.exerciseName === exerciseName)?.sets;
    expect(sets?.map(set => formatSetValues(set))).toEqual([valuesText]);
  }
);
