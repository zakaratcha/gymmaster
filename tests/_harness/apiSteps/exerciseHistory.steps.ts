import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { ApiError } from '../../../src/services/api/api.models';
import type {
  ExerciseHistoryEntry,
  ExerciseHistoryResponse
} from '../../../src/services/exerciseHistory/exerciseHistory.models';
import { createClient } from '../commands/clients/createClient';
import {
  getExerciseHistory,
  getExerciseHistoryForTrainer,
  getExerciseHistoryWithoutAuth
} from '../commands/exerciseHistory/exerciseHistory';
import { createExercise } from '../commands/exercises/createExercise';
import { updateExercise } from '../commands/exercises/updateExercise';
import {
  completeWorkoutSession,
  createWorkoutSession,
  updateWorkoutSession
} from '../commands/workoutSessions/workoutSessions';
import { parseWeightRepsSets, toSetInput, toStoredSet, type WeightRepsSet } from '../utils/setValues';
import type { ApiWorld } from '../world.api';

const MISSING_EXERCISE_ID = '00000000-0000-0000-0000-000000000000';
const MISSING_CLIENT_ID = '00000000-0000-0000-0000-000000000000';

function setApiError(this: ApiWorld, error: unknown): void {
  if (error instanceof ApiError) {
    this.lastError = error;
    return;
  }

  throw error;
}

function requireClientId(this: ApiWorld): string {
  if (this.client === undefined) {
    throw new Error('Нет клиента для истории упражнения');
  }

  return this.client.id;
}

function requireExercise(this: ApiWorld, name: string): { readonly id: string; readonly name: string } {
  const exercise = this.exercises?.find(item => item.name === name);
  if (exercise === undefined) {
    throw new Error(`Нет упражнения «${name}» для истории`);
  }

  return exercise;
}

function rememberHistory(
  this: ApiWorld,
  sessionId: string,
  groups: readonly { readonly exerciseName: string; readonly sets: readonly WeightRepsSet[] }[]
): void {
  const byName = new Map<string, WeightRepsSet[]>();
  for (const group of groups) {
    const sets = byName.get(group.exerciseName) ?? [];
    sets.push(...group.sets);
    byName.set(group.exerciseName, sets);
  }

  const fixtures = [...(this.historyFixtures ?? [])];
  for (const [exerciseName, sets] of byName) {
    fixtures.push({ sessionId, exerciseName, sets });
  }
  this.historyFixtures = fixtures;
}

async function saveSession(
  this: ApiWorld,
  clientId: string,
  groups: readonly {
    readonly exerciseId: string;
    readonly exerciseName: string;
    readonly sets: readonly WeightRepsSet[];
  }[],
  complete: boolean
): Promise<void> {
  const created = await createWorkoutSession(clientId, { splitTag: 'сила' });
  await updateWorkoutSession(clientId, created.workoutSession.id, {
    exercises: groups.map(group => ({ exerciseId: group.exerciseId, sets: group.sets.map(set => toSetInput(set)) }))
  });

  if (!complete) {
    this.workoutSession = created.workoutSession;
    return;
  }

  const completed = await completeWorkoutSession(clientId, created.workoutSession.id);
  this.workoutSession = completed.workoutSession;
  rememberHistory.call(
    this,
    completed.workoutSession.id,
    groups.map(group => ({ exerciseName: group.exerciseName, sets: group.sets }))
  );
}

async function readHistory(this: ApiWorld, clientId: string, exerciseId: string): Promise<void> {
  try {
    this.exerciseHistory = await getExerciseHistory(clientId, exerciseId);
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
}

function reversed<T>(values: readonly T[]): T[] {
  const result: T[] = [];
  for (let index = values.length - 1; index >= 0; index -= 1) {
    const value = values[index];
    if (value !== undefined) {
      result.push(value);
    }
  }

  return result;
}

function requireHistory(this: ApiWorld): ExerciseHistoryResponse {
  if (this.exerciseHistory === undefined) {
    throw new Error('История упражнения не загружена');
  }

  return this.exerciseHistory;
}

Given('подготовлены клиент и упражнения для истории упражнения', async function (this: ApiWorld) {
  this.client = await createClient({ name: 'Анна' });
  const squat = await createExercise({ name: 'Присед' });
  const bench = await createExercise({ name: 'Жим' });
  this.exercise = squat;
  this.exercises = [squat, bench];
  this.historyFixtures = [];
});

Given(
  'завершена тренировка с упражнением {string} и подходами {string}',
  async function (this: ApiWorld, exerciseName: string, setsText: string) {
    const exercise = requireExercise.call(this, exerciseName);
    await saveSession.call(
      this,
      requireClientId.call(this),
      [{ exerciseId: exercise.id, exerciseName, sets: parseWeightRepsSets(setsText) }],
      true
    );
  }
);

Given(
  'завершена тренировка с упражнением {string} без подходов',
  async function (this: ApiWorld, exerciseName: string) {
    const exercise = requireExercise.call(this, exerciseName);
    await saveSession.call(
      this,
      requireClientId.call(this),
      [{ exerciseId: exercise.id, exerciseName, sets: [] }],
      true
    );
  }
);

Given(
  'начата тренировка с упражнением {string} и подходами {string}',
  async function (this: ApiWorld, exerciseName: string, setsText: string) {
    const exercise = requireExercise.call(this, exerciseName);
    await saveSession.call(
      this,
      requireClientId.call(this),
      [{ exerciseId: exercise.id, exerciseName, sets: parseWeightRepsSets(setsText) }],
      false
    );
  }
);

Given(
  'у другого клиента завершена тренировка с упражнением {string} и подходами {string}',
  async function (this: ApiWorld, exerciseName: string, setsText: string) {
    const exercise = requireExercise.call(this, exerciseName);
    this.secondaryClient = await createClient({ name: 'Борис' });
    const created = await createWorkoutSession(this.secondaryClient.id, { splitTag: 'чужая' });
    await updateWorkoutSession(this.secondaryClient.id, created.workoutSession.id, {
      exercises: [{ exerciseId: exercise.id, sets: parseWeightRepsSets(setsText).map(set => toSetInput(set)) }]
    });
    await completeWorkoutSession(this.secondaryClient.id, created.workoutSession.id);
  }
);

Given(
  'завершена тренировка с двумя вхождениями {string}: {string} и {string}',
  async function (this: ApiWorld, exerciseName: string, firstSets: string, secondSets: string) {
    const exercise = requireExercise.call(this, exerciseName);
    await saveSession.call(
      this,
      requireClientId.call(this),
      [
        { exerciseId: exercise.id, exerciseName, sets: parseWeightRepsSets(firstSets) },
        { exerciseId: exercise.id, exerciseName, sets: parseWeightRepsSets(secondSets) }
      ],
      true
    );
  }
);

Given('упражнение {string} перенесено в архив через API', async function (this: ApiWorld, exerciseName: string) {
  const exercise = requireExercise.call(this, exerciseName);
  await updateExercise(exercise.id, { archived: true });
});

Given('упражнение {string} возвращено из архива через API', async function (this: ApiWorld, exerciseName: string) {
  const exercise = requireExercise.call(this, exerciseName);
  await updateExercise(exercise.id, { archived: false });
});

Given(
  'упражнению {string} поставлена через API единственная мера {string}',
  async function (this: ApiWorld, exerciseName: string, measureId: string) {
    const { id } = requireExercise.call(this, exerciseName);
    const updated = await updateExercise(id, { measures: [{ id: measureId }] });
    this.exercises = this.exercises?.map(item => (item.id === id ? updated : item));
  }
);

When('я запрашиваю историю упражнения {string} через API', async function (this: ApiWorld, exerciseName: string) {
  const exercise = requireExercise.call(this, exerciseName);
  await readHistory.call(this, requireClientId.call(this), exercise.id);
});

When(
  'я запрашиваю историю упражнения {string} у чужого клиента через API',
  async function (this: ApiWorld, exerciseName: string) {
    if (this.trainerClient === undefined) {
      throw new Error('Нет чужого клиента');
    }

    const exercise = requireExercise.call(this, exerciseName);
    await readHistory.call(this, this.trainerClient.id, exercise.id);
  }
);

When(
  'я запрашиваю историю упражнения {string} у несуществующего клиента через API',
  async function (this: ApiWorld, exerciseName: string) {
    const exercise = requireExercise.call(this, exerciseName);
    await readHistory.call(this, MISSING_CLIENT_ID, exercise.id);
  }
);

When('я запрашиваю историю чужого упражнения через API', async function (this: ApiWorld) {
  if (this.foreignExercise === undefined) {
    throw new Error('Нет чужого упражнения');
  }

  await readHistory.call(this, requireClientId.call(this), this.foreignExercise.id);
});

When('я запрашиваю историю несуществующего упражнения через API', async function (this: ApiWorld) {
  await readHistory.call(this, requireClientId.call(this), MISSING_EXERCISE_ID);
});

When(
  'я запрашиваю историю упражнения {string} через API от имени другого тренера',
  async function (this: ApiWorld, exerciseName: string) {
    const exercise = requireExercise.call(this, exerciseName);
    try {
      this.exerciseHistory = await getExerciseHistoryForTrainer(requireClientId.call(this), exercise.id);
      this.lastError = undefined;
    } catch (error) {
      setApiError.call(this, error);
    }
  }
);

When(
  'я запрашиваю историю упражнения {string} через API без авторизации',
  async function (this: ApiWorld, exerciseName: string) {
    const exercise = requireExercise.call(this, exerciseName);
    try {
      this.exerciseHistory = await getExerciseHistoryWithoutAuth(requireClientId.call(this), exercise.id);
      this.lastError = undefined;
    } catch (error) {
      setApiError.call(this, error);
    }
  }
);

Then('история упражнения пуста', function (this: ApiWorld) {
  expect(requireHistory.call(this).entries).toEqual([]);
});

Then('история упражнения содержит имя клиента и название {string}', function (this: ApiWorld, exerciseName: string) {
  const history = requireHistory.call(this);
  expect(history.clientName).toBe(this.client?.name);
  expect(history.exerciseName).toBe(exerciseName);
});

Then('история упражнения {string} содержит завершённые тренировки', function (this: ApiWorld, exerciseName: string) {
  const history = requireHistory.call(this);
  const fixtures = (this.historyFixtures ?? []).filter(fixture => fixture.exerciseName === exerciseName);
  expect(history.entries.map(entry => entry.sessionId)).toEqual(reversed(fixtures.map(fixture => fixture.sessionId)));
  expect(history.entries.map(entry => entry.sets)).toStrictEqual(
    reversed(fixtures.map(fixture => fixture.sets.map(set => toStoredSet(set))))
  );
});

Then('в истории упражнения одна запись с подходами по порядку', function (this: ApiWorld) {
  const history = requireHistory.call(this);
  const fixture = this.historyFixtures?.[0];
  expect(history.entries).toHaveLength(1);
  expect(history.entries[0]?.sessionId).toBe(fixture?.sessionId);
  expect(history.entries[0]?.sets).toStrictEqual(fixture?.sets.map(set => toStoredSet(set)));
});

When(
  'я запрашиваю историю упражнений {string} и {string} через API',
  async function (this: ApiWorld, firstName: string, secondName: string) {
    const clientId = requireClientId.call(this);
    const histories = new Map<string, ExerciseHistoryResponse>();
    for (const name of [firstName, secondName]) {
      histories.set(name, await getExerciseHistory(clientId, requireExercise.call(this, name).id));
    }

    this.exerciseHistories = histories;
  }
);

function requireNamedHistory(this: ApiWorld, exerciseName: string): ExerciseHistoryResponse {
  const history = this.exerciseHistories?.get(exerciseName);
  if (history === undefined) {
    throw new Error(`История упражнения «${exerciseName}» не загружена`);
  }

  return history;
}

function requireCurrentSessionId(this: ApiWorld): string {
  if (this.workoutSession === undefined) {
    throw new Error('Нет тренировки для проверки истории');
  }

  return this.workoutSession.id;
}

Then(
  'история упражнения {string} содержит эту тренировку только с подходами {string}',
  function (this: ApiWorld, exerciseName: string, setsText: string) {
    const entries = requireNamedHistory
      .call(this, exerciseName)
      .entries.filter(entry => entry.sessionId === requireCurrentSessionId.call(this));
    expect(entries).toHaveLength(1);
    expect(entries[0]?.sets).toStrictEqual(parseWeightRepsSets(setsText).map(set => toStoredSet(set)));
  }
);

/** Единственный подход строки истории: меры и значения по порядку, других полей у подхода нет. */
function expectOnlySet(entry: ExerciseHistoryEntry | undefined, table: DataTable): void {
  expect(entry?.sets).toHaveLength(1);
  const [set] = entry?.sets ?? [];
  expect(Object.keys(set ?? {})).toEqual(['values']);
  expect(
    set?.values.map(({ measure, value }) => ({
      мера: measure.name,
      id: measure.id,
      вид: measure.kind,
      значение: String(value)
    }))
  ).toEqual(table.hashes());
}

Then(
  'в истории упражнения {string} эта тренировка с единственным подходом только из значений:',
  function (this: ApiWorld, exerciseName: string, table: DataTable) {
    const { entries } = requireNamedHistory.call(this, exerciseName);
    expect(entries.map(entry => entry.sessionId)).toEqual([requireCurrentSessionId.call(this)]);
    expectOnlySet(entries[0], table);
  }
);

Then(
  'в строке {int} истории упражнения единственный подход только из значений:',
  function (this: ApiWorld, position: number, table: DataTable) {
    expectOnlySet(requireHistory.call(this).entries[position - 1], table);
  }
);

Then('история упражнения {string} не содержит эту тренировку', function (this: ApiWorld, exerciseName: string) {
  const sessionId = requireCurrentSessionId.call(this);
  expect(requireNamedHistory.call(this, exerciseName).entries.map(entry => entry.sessionId)).not.toContain(sessionId);
});
