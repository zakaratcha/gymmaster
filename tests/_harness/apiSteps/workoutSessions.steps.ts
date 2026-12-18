import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { ApiError } from '../../../src/services/api/api.models';
import { toWeightRepsSets } from '../../../src/services/setValues/setValues.utils';
import type {
  CompletedWorkoutSessionsResponse,
  CompleteWorkoutSessionRequest,
  CreateWorkoutSessionRequest,
  UnmarkedSetsChoice,
  UpdateWorkoutSessionRequest,
  WorkoutSession,
  WorkoutSessionSet,
  WorkoutSessionSetStatus,
  WorkoutSessionSetTarget
} from '../../../src/services/workoutSessions/workoutSessions.models';
import { createClient, createClientForTrainer } from '../commands/clients/createClient';
import { getExerciseHistory } from '../commands/exerciseHistory/exerciseHistory';
import { createExercise, createExerciseForTrainer } from '../commands/exercises/createExercise';
import { updateExercise } from '../commands/exercises/updateExercise';
import { createPlan, createPlanForTrainer } from '../commands/plans/plans';
import {
  cancelWorkoutSession,
  cancelWorkoutSessionForTrainer,
  cancelWorkoutSessionWithoutAuth,
  completeWorkoutSession,
  completeWorkoutSessionForTrainer,
  completeWorkoutSessionWithoutAuth,
  createWorkoutSession,
  createWorkoutSessionForTrainer,
  createWorkoutSessionWithoutAuth,
  getActiveWorkoutSession,
  getActiveWorkoutSessionForTrainer,
  getActiveWorkoutSessionWithoutAuth,
  getLatestCompletedWorkoutSession,
  getLatestCompletedWorkoutSessionForTrainer,
  getLatestCompletedWorkoutSessionWithoutAuth,
  getPreviousWorkoutSession,
  getPreviousWorkoutSessionWithoutAuth,
  getWorkoutSession,
  getWorkoutSessionForTrainer,
  getWorkoutSessionWithoutAuth,
  listActiveWorkoutSessions,
  listActiveWorkoutSessionsForTrainer,
  listActiveWorkoutSessionsWithoutAuth,
  listCompletedWorkoutSessions,
  listCompletedWorkoutSessionsForTrainer,
  listCompletedWorkoutSessionsWithoutAuth,
  listCompletedWorkoutSessionsWithRepeatedTag,
  markAllWorkoutSetsDone,
  toSetValueInputs,
  toUpdateWorkoutSessionRequest,
  updateWorkoutSession,
  updateWorkoutSessionForTrainer,
  updateWorkoutSessionWithoutAuth
} from '../commands/workoutSessions/workoutSessions';
import { parsePlanText } from '../utils/planText';
import { formatSet, parseExerciseRows, parseWeightRepsSet, toSetInput } from '../utils/setValues';
import type { ApiWorld } from '../world.api';

const INVALID_ID = '00000000-0000-0000-0000-000000000000';
const STARTED_AT_RESOLUTION_MS = 10;

function setApiError(this: ApiWorld, error: unknown): void {
  if (error instanceof ApiError) {
    this.lastError = error;
    return;
  }

  throw error;
}

function substituteIdIfPresent(value: string, placeholder: string, id: string | undefined): string {
  if (!value.includes(placeholder)) {
    return value;
  }

  if (id === undefined) {
    throw new Error(`Подстановка ${placeholder} недоступна: объект не создан в предыстории сценария`);
  }

  return value.replaceAll(placeholder, id);
}

function substituteIds(this: ApiWorld, value: string): string {
  const placeholders: readonly (readonly [string, string | undefined])[] = [
    ['<clientId>', this.client?.id],
    ['<planId>', this.plan?.id],
    ['<firstExerciseId>', this.exercises?.[0]?.id],
    ['<secondExerciseId>', this.exercises?.[1]?.id],
    ['<thirdExerciseId>', this.exercises?.[2]?.id],
    ['<fourthExerciseId>', this.exercises?.[3]?.id],
    ['<foreignExerciseId>', this.foreignExercise?.id],
    ['<archivedExerciseId>', this.archivedExercise?.id],
    ['<invalidExerciseId>', INVALID_ID]
  ];

  let result = value;
  for (const [placeholder, id] of placeholders) {
    result = substituteIdIfPresent(result, placeholder, id);
  }

  return result;
}

function requireClient(this: ApiWorld): string {
  if (this.client === undefined) {
    throw new Error('Нет клиента для операции с тренировкой');
  }

  return this.client.id;
}

function requirePlanId(this: ApiWorld): string {
  if (this.plan === undefined) {
    throw new Error('Нет плана для операции с тренировкой');
  }

  return this.plan.id;
}

function requireSessionId(this: ApiWorld): string {
  if (this.workoutSession === undefined) {
    throw new Error('Нет сессии для операции с тренировкой');
  }

  return this.workoutSession.id;
}

function saveWorkoutSession(this: ApiWorld, response: { readonly workoutSession: ApiWorld['workoutSession'] }): void {
  const session = response.workoutSession;
  if (session === undefined) {
    throw new Error('API не вернул тренировку');
  }

  this.workoutSession = session;
  this.workoutSessions = [...(this.workoutSessions ?? []), session];
  this.lastError = undefined;
}

Given('подготовлены клиент и план тренировки для сессии', async function (this: ApiWorld) {
  const client = await createClient({ name: 'Анна' });
  const exerciseNames = ['Присед', 'Жим', 'Тяга', 'Разгибание'];
  const exercises = [];
  for (const name of exerciseNames) {
    exercises.push(await createExercise({ name }));
  }

  const firstExercise = exercises[0];
  if (firstExercise === undefined) {
    throw new Error('Нет упражнения для плана тренировки');
  }

  this.client = client;
  this.exercise = firstExercise;
  this.exercises = exercises;
  this.plan = await createPlan(client.id, {
    plannedDate: '2099-12-31',
    splitTag: 'сила',
    exercises: [
      {
        exerciseId: exercises[0]?.id ?? '',
        sets: [toSetInput({ reps: 8, weightKg: 80.5 }), toSetInput({ reps: 10, weightKg: 82.5 })]
      },
      { exerciseId: exercises[1]?.id ?? '', sets: [toSetInput({ reps: 10, weightKg: 50 })] },
      { exerciseId: exercises[2]?.id ?? '', sets: [toSetInput({ reps: 5, weightKg: 100 })] },
      { exerciseId: exercises[3]?.id ?? '', sets: [toSetInput({ reps: 12, weightKg: 40 })] }
    ]
  });
});

Given('существует второй клиент и план для сессии', async function (this: ApiWorld) {
  const firstExercise = this.exercises?.[0];
  if (firstExercise === undefined) {
    throw new Error('Нет упражнения для второго плана');
  }

  this.secondaryClient = await createClient({ name: 'Борис' });
  this.secondaryPlan = await createPlan(this.secondaryClient.id, {
    plannedDate: '2099-12-31',
    splitTag: 'второй',
    exercises: [{ exerciseId: firstExercise.id, sets: [toSetInput({ reps: 12, weightKg: 60 })] }]
  });
});

Given('существует клиент другого тренера', async function (this: ApiWorld) {
  this.trainerClient = await createClientForTrainer({ name: 'Второй тренер' });
});

Given('существует активная тренировка другого тренера', async function (this: ApiWorld) {
  const trainerClient = this.trainerClient ?? (await createClientForTrainer({ name: 'Второй тренер' }));
  this.trainerClient = trainerClient;

  const trainerExercise = await createExerciseForTrainer({ name: 'Жим второго тренера' });

  const trainerPlan = await createPlanForTrainer(trainerClient.id, {
    plannedDate: '2099-12-31',
    splitTag: 'чужой',
    exercises: [{ exerciseId: trainerExercise.id, sets: [toSetInput({ reps: 10, weightKg: 40 })] }]
  });
  const created = await createWorkoutSessionForTrainer(trainerClient.id, { plannedWorkoutId: trainerPlan.id });
  this.trainerWorkoutSession = created.workoutSession;
});

Given('существует чужое упражнение для сессии {string}', async function (this: ApiWorld, name: string) {
  this.foreignExercise = await createExerciseForTrainer({ name });
});

Given('существует архивное упражнение для сессии {string}', async function (this: ApiWorld, name: string) {
  const exercise = await createExercise({ name });
  this.archivedExercise = await updateExercise(exercise.id, { archived: true });
});

Given('создана тренировка через API', async function (this: ApiWorld) {
  const response = await createWorkoutSession(requireClient.call(this), { plannedWorkoutId: requirePlanId.call(this) });
  saveWorkoutSession.call(this, response);
});

Given('тренировка по созданному плану завершена через API', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  const created = await createWorkoutSession(clientId, { plannedWorkoutId: requirePlanId.call(this) });
  const completed = await completeWorkoutSession(clientId, created.workoutSession.id);
  expect(completed.workoutSession.status).toBe('completed');
});

Given('тренировка по созданному плану отменена через API', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  const created = await createWorkoutSession(clientId, { plannedWorkoutId: requirePlanId.call(this) });
  await cancelWorkoutSession(clientId, created.workoutSession.id);
});

When('я начинаю тренировку через API', async function (this: ApiWorld) {
  try {
    const response = await createWorkoutSession(requireClient.call(this), {
      plannedWorkoutId: requirePlanId.call(this)
    });
    saveWorkoutSession.call(this, response);
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я начинаю тренировку через API без плана с тегом {string}', async function (this: ApiWorld, splitTag: string) {
  try {
    const response = await createWorkoutSession(requireClient.call(this), { splitTag });
    saveWorkoutSession.call(this, response);
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я начинаю тренировку через API с телом JSON:', async function (this: ApiWorld, json: string) {
  try {
    const payload = JSON.parse(substituteIds.call(this, json)) as CreateWorkoutSessionRequest;
    saveWorkoutSession.call(this, await createWorkoutSession(requireClient.call(this), payload));
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я начинаю тренировку через API для второго клиента', async function (this: ApiWorld) {
  if (this.secondaryClient === undefined || this.secondaryPlan === undefined) {
    throw new Error('Нет второго клиента и плана');
  }

  // Пауза нужна, чтобы startedAt второй сессии отличался от первой: без неё порядок в списке недетерминирован.
  await new Promise(resolve => {
    setTimeout(resolve, STARTED_AT_RESOLUTION_MS);
  });

  try {
    saveWorkoutSession.call(
      this,
      await createWorkoutSession(this.secondaryClient.id, { plannedWorkoutId: this.secondaryPlan.id })
    );
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я начинаю тренировку через API для чужого клиента', async function (this: ApiWorld) {
  try {
    saveWorkoutSession.call(
      this,
      await createWorkoutSessionForTrainer(requireClient.call(this), { plannedWorkoutId: requirePlanId.call(this) })
    );
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я начинаю тренировку через API с чужим планом', async function (this: ApiWorld) {
  if (this.trainerClient === undefined) {
    throw new Error('Нет клиента второго тренера');
  }

  try {
    saveWorkoutSession.call(
      this,
      await createWorkoutSessionForTrainer(this.trainerClient.id, { plannedWorkoutId: requirePlanId.call(this) })
    );
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я начинаю тренировку через API без авторизации', async function (this: ApiWorld) {
  try {
    saveWorkoutSession.call(
      this,
      await createWorkoutSessionWithoutAuth(requireClient.call(this), { plannedWorkoutId: requirePlanId.call(this) })
    );
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю тренировку через API', async function (this: ApiWorld) {
  try {
    const response = await getWorkoutSession(requireClient.call(this), requireSessionId.call(this));
    this.workoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю активную тренировку через API', async function (this: ApiWorld) {
  try {
    const response = await getActiveWorkoutSession(requireClient.call(this));
    this.activeWorkoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю список активных тренировок через API', async function (this: ApiWorld) {
  try {
    const response = await listActiveWorkoutSessions();
    this.activeWorkoutSessions = response.workoutSessions;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю список активных тренировок через API от имени другого тренера', async function (this: ApiWorld) {
  try {
    const response = await listActiveWorkoutSessionsForTrainer();
    this.activeWorkoutSessions = response.workoutSessions;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю список активных тренировок через API без авторизации', async function (this: ApiWorld) {
  try {
    const response = await listActiveWorkoutSessionsWithoutAuth();
    this.activeWorkoutSessions = response.workoutSessions;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю последнюю завершённую тренировку через API', async function (this: ApiWorld) {
  try {
    const response = await getLatestCompletedWorkoutSession(requireClient.call(this));
    this.latestCompletedSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я обновляю тренировку через API с телом JSON:', async function (this: ApiWorld, json: string) {
  try {
    const payload = JSON.parse(substituteIds.call(this, json)) as UpdateWorkoutSessionRequest;
    const response = await updateWorkoutSession(requireClient.call(this), requireSessionId.call(this), payload);
    this.workoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

async function completeCurrentSession(this: ApiWorld, payload?: CompleteWorkoutSessionRequest): Promise<void> {
  const currentId = this.workoutSession?.id;
  const hasEarlierCompleted = (this.workoutSessions ?? []).some(
    session => session.status === 'completed' && session.id !== currentId
  );
  if (hasEarlierCompleted) {
    await new Promise(resolve => {
      setTimeout(resolve, STARTED_AT_RESOLUTION_MS);
    });
  }

  try {
    const response = await completeWorkoutSession(requireClient.call(this), requireSessionId.call(this), payload);
    const completedSession = response.workoutSession;
    this.workoutSession = completedSession;
    this.workoutSessions = (this.workoutSessions ?? []).map(session =>
      session.id === completedSession.id ? completedSession : session
    );
    this.firstCompletedAt ??= completedSession.completedAt;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
}

When('я завершаю тренировку через API', async function (this: ApiWorld) {
  await completeCurrentSession.call(this);
});

// Строка уходит как есть, чтобы проверять и неизвестные значения.
When('я завершаю тренировку через API с выбором {string}', async function (this: ApiWorld, unmarkedSets: string) {
  await completeCurrentSession.call(this, { unmarkedSets: unmarkedSets as UnmarkedSetsChoice });
});

When('я запрашиваю тренировку через API от имени другого тренера', async function (this: ApiWorld) {
  try {
    const response = await getWorkoutSessionForTrainer(requireClient.call(this), requireSessionId.call(this));
    this.workoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я обновляю тренировку через API от имени другого тренера', async function (this: ApiWorld) {
  const exerciseId = this.exercises?.[0]?.id;
  if (exerciseId === undefined) {
    throw new Error('Нет упражнения для чужого обновления');
  }

  try {
    const response = await updateWorkoutSessionForTrainer(requireClient.call(this), requireSessionId.call(this), {
      exercises: [{ exerciseId, sets: [toSetInput({ reps: 9, weightKg: 45 })] }]
    });
    this.workoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я завершаю тренировку через API от имени другого тренера', async function (this: ApiWorld) {
  try {
    const response = await completeWorkoutSessionForTrainer(requireClient.call(this), requireSessionId.call(this));
    this.workoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю активную тренировку через API от имени другого тренера', async function (this: ApiWorld) {
  try {
    const response = await getActiveWorkoutSessionForTrainer(requireClient.call(this));
    this.activeWorkoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю последнюю завершённую тренировку от имени другого тренера', async function (this: ApiWorld) {
  try {
    const response = await getLatestCompletedWorkoutSessionForTrainer(requireClient.call(this));
    this.latestCompletedSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю тренировку через API без авторизации', async function (this: ApiWorld) {
  try {
    const response = await getWorkoutSessionWithoutAuth(requireClient.call(this), requireSessionId.call(this));
    this.workoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю активную тренировку через API без авторизации', async function (this: ApiWorld) {
  try {
    const response = await getActiveWorkoutSessionWithoutAuth(requireClient.call(this));
    this.activeWorkoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я запрашиваю последнюю завершённую тренировку без авторизации', async function (this: ApiWorld) {
  try {
    const response = await getLatestCompletedWorkoutSessionWithoutAuth(requireClient.call(this));
    this.latestCompletedSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я обновляю тренировку через API без авторизации', async function (this: ApiWorld) {
  const exerciseId = this.exercises?.[0]?.id;
  if (exerciseId === undefined) {
    throw new Error('Нет упражнения для неавторизованного обновления');
  }

  try {
    const response = await updateWorkoutSessionWithoutAuth(requireClient.call(this), requireSessionId.call(this), {
      exercises: [{ exerciseId, sets: [toSetInput({ reps: 9, weightKg: 45 })] }]
    });
    this.workoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я завершаю тренировку через API без авторизации', async function (this: ApiWorld) {
  try {
    const response = await completeWorkoutSessionWithoutAuth(requireClient.call(this), requireSessionId.call(this));
    this.workoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

/** Упражнения плана в тренировке после старта: подходы неотмеченные, цель — подход плана. */
function planExercisesInSession(this: ApiWorld): unknown {
  return this.plan?.exercises.map(exercise => ({
    exerciseId: exercise.exerciseId,
    exerciseName: exercise.exerciseName,
    measures: exercise.measures,
    sets: exercise.sets.map(({ values }) => ({
      id: expect.stringMatching(/\S/),
      values,
      status: 'pending',
      target: { values }
    }))
  }));
}

Then('созданная тренировка копирует план', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSession).toMatchObject({
    clientId: this.client?.id,
    plannedWorkoutId: this.plan?.id,
    splitTag: this.plan?.splitTag,
    status: 'in_progress',
    startedAt: expect.any(String)
  });
  expect(this.workoutSession?.exercises).toEqual(planExercisesInSession.call(this));
});

Then('созданная тренировка прочитана', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSession?.id).toBe(this.workoutSessions?.[0]?.id);
  expect(this.workoutSession?.exercises).toEqual(planExercisesInSession.call(this));
  expect(this.workoutSession?.exercises).toEqual(this.workoutSessions?.[0]?.exercises);
});

Then('прочитанная тренировка содержит план', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSession?.plan).toEqual(this.plan);
});

Then('прочитанная тренировка содержит изменённый план', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSession?.plan).toEqual(this.plan);
  expect(this.workoutSession?.plan?.exercises).toEqual([
    expect.objectContaining({ exerciseId: this.exercises?.[0]?.id, exerciseName: 'Присед' })
  ]);
  expect(this.workoutSession?.plan?.exercises[0]?.sets.map(set => formatSet(set))).toEqual(['12×90']);
});

Then(
  'план в ответе тренировки содержит упражнение {string} без поля restSeconds',
  function (this: ApiWorld, exerciseName: string) {
    expect(this.lastError).toBeUndefined();
    const exercise = this.workoutSession?.plan?.exercises.find(item => item.exerciseName === exerciseName);
    expect(exercise).toBeDefined();
    // Ключа нет в JSON ответа совсем: `restSeconds: null` тоже нарушение.
    expect(Object.hasOwn(exercise ?? {}, 'restSeconds')).toBe(false);
  }
);

Then('прочитанная тренировка без плана', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSession?.plan).toBeNull();
});

Then('созданная тренировка без плана имеет тег {string}', function (this: ApiWorld, splitTag: string) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSession?.splitTag).toBe(splitTag);
  expect(this.workoutSession?.plannedWorkoutId).toBeUndefined();
});

Then('созданная тренировка без плана не содержит упражнений', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSession?.exercises).toEqual([]);
});

Then('активная тренировка является созданной', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.activeWorkoutSession?.id).toBe(this.workoutSession?.id);
});

Then('активной тренировки нет', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.activeWorkoutSession).toBeNull();
});

Then('список активных тренировок через API содержит обе сессии по времени старта', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.activeWorkoutSessions?.map(session => session.clientId)).toEqual([
    this.client?.id,
    this.secondaryClient?.id
  ]);
  expect(this.activeWorkoutSessions).toEqual([
    expect.objectContaining({
      id: this.workoutSessions?.[0]?.id,
      clientId: this.client?.id,
      clientName: this.client?.name,
      splitTag: this.plan?.splitTag,
      startedAt: this.workoutSessions?.[0]?.startedAt
    }),
    expect.objectContaining({
      id: this.workoutSessions?.[1]?.id,
      clientId: this.secondaryClient?.id,
      clientName: this.secondaryClient?.name,
      splitTag: this.secondaryPlan?.splitTag,
      startedAt: this.workoutSessions?.[1]?.startedAt
    })
  ]);
});

Then('список активных тренировок через API содержит только свою сессию', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.activeWorkoutSessions?.map(session => session.id)).toEqual([this.workoutSession?.id]);
  expect(this.activeWorkoutSessions?.map(session => session.clientId)).toEqual([this.client?.id]);
});

Then('список активных тренировок через API не содержит чужую сессию', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  if (this.workoutSession === undefined || this.client === undefined) {
    throw new Error('Нет собственной сессии для проверки изоляции');
  }

  expect(this.activeWorkoutSessions?.map(session => session.id)).not.toContain(this.workoutSession.id);
  expect(this.activeWorkoutSessions?.map(session => session.clientId)).not.toContain(this.client.id);
});

Then('список активных тренировок через API пуст', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.activeWorkoutSessions).toEqual([]);
});

Then('список активных тренировок через API не содержит завершённую сессию', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.activeWorkoutSessions).toEqual([]);
});

Then('последняя завершённая тренировка является созданной', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.latestCompletedSession?.id).toBe(this.workoutSessions?.[0]?.id);
  expect(this.latestCompletedSession?.status).toBe('completed');
});

Then('агрегатный PATCH заменяет упражнения и подходы', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  for (const set of this.workoutSession?.exercises.flatMap(exercise => exercise.sets) ?? []) {
    expect(set).toMatchObject({ id: expect.stringMatching(/\S/), status: 'done', target: null });
  }
  expect(
    this.workoutSession?.exercises.map(exercise => ({
      exerciseId: exercise.exerciseId,
      exerciseName: exercise.exerciseName,
      sets: exercise.sets.map(set => formatSet(set))
    }))
  ).toEqual([
    {
      exerciseId: this.exercises?.[3]?.id,
      exerciseName: 'Разгибание',
      sets: ['12×40', '8×42.5']
    },
    {
      exerciseId: this.exercises?.[0]?.id,
      exerciseName: 'Присед',
      sets: ['9×81']
    },
    {
      exerciseId: this.exercises?.[1]?.id,
      exerciseName: 'Жим',
      sets: ['10×50']
    }
  ]);
});

Then('тренировка завершена', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSession?.status).toBe('completed');
  expect(this.workoutSession?.completedAt).toEqual(expect.any(String));
});

Then('повторное завершение сохраняет время завершения', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSession?.status).toBe('completed');
  expect(this.workoutSession?.completedAt).toBe(this.firstCompletedAt);
});

Then('для двух клиентов созданы активные тренировки', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSessions).toHaveLength(2);
  expect(this.workoutSessions?.map(session => session.clientId)).toEqual([this.client?.id, this.secondaryClient?.id]);
  expect(this.workoutSessions?.every(session => session.status === 'in_progress')).toBe(true);
});

Then('после завершения создана новая тренировка', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSessions).toHaveLength(2);
  const [completedSession, newSession] = this.workoutSessions ?? [];
  expect(completedSession?.status).toBe('completed');
  expect(newSession?.status).toBe('in_progress');
  expect(newSession?.id).not.toBe(completedSession?.id);
});

When(
  'я начинаю тренировку через API для второго клиента без плана с тегом {string}',
  async function (this: ApiWorld, splitTag: string) {
    if (this.secondaryClient === undefined) {
      throw new Error('Нет второго клиента');
    }

    try {
      saveWorkoutSession.call(this, await createWorkoutSession(this.secondaryClient.id, { splitTag }));
    } catch (error) {
      setApiError.call(this, error);
    }
  }
);

When('я запрашиваю прошлую аналогичную тренировку через API', async function (this: ApiWorld) {
  try {
    const response = await getPreviousWorkoutSession(requireClient.call(this), requireSessionId.call(this));
    this.previousWorkoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When(
  'я запрашиваю прошлую аналогичную тренировку через API для сессии {int}',
  async function (this: ApiWorld, position: number) {
    const session = this.workoutSessions?.[position - 1];
    if (session === undefined) {
      throw new Error(`Нет сессии ${position}`);
    }

    try {
      const response = await getPreviousWorkoutSession(session.clientId, session.id);
      this.previousWorkoutSession = response.workoutSession;
      this.lastError = undefined;
    } catch (error) {
      setApiError.call(this, error);
    }
  }
);

When(
  'я запрашиваю прошлую аналогичную тренировку через API для тренировки другого тренера',
  async function (this: ApiWorld) {
    if (this.trainerClient === undefined || this.trainerWorkoutSession === undefined) {
      throw new Error('Нет тренировки другого тренера');
    }

    try {
      const response = await getPreviousWorkoutSession(this.trainerClient.id, this.trainerWorkoutSession.id);
      this.previousWorkoutSession = response.workoutSession;
      this.lastError = undefined;
    } catch (error) {
      setApiError.call(this, error);
    }
  }
);

When(
  'я запрашиваю прошлую аналогичную тренировку через API для несуществующей сессии',
  async function (this: ApiWorld) {
    try {
      const response = await getPreviousWorkoutSession(requireClient.call(this), INVALID_ID);
      this.previousWorkoutSession = response.workoutSession;
      this.lastError = undefined;
    } catch (error) {
      setApiError.call(this, error);
    }
  }
);

When('я запрашиваю прошлую аналогичную тренировку через API без авторизации', async function (this: ApiWorld) {
  try {
    const response = await getPreviousWorkoutSessionWithoutAuth(requireClient.call(this), requireSessionId.call(this));
    this.previousWorkoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

Then('прошлая аналогичная тренировка — сессия {int}', function (this: ApiWorld, position: number) {
  const expected = this.workoutSessions?.[position - 1];
  if (expected === undefined) {
    throw new Error(`Нет сессии ${position}`);
  }

  expect(this.lastError).toBeUndefined();
  expect(this.previousWorkoutSession).toMatchObject({
    id: expected.id,
    clientId: expected.clientId,
    splitTag: expected.splitTag,
    status: 'completed',
    completedAt: expected.completedAt,
    exercises: expected.exercises
  });
});

Then('прошлой аналогичной тренировки нет', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.previousWorkoutSession).toBeNull();
});

function requireSessionAt(this: ApiWorld, position: number): WorkoutSession {
  const session = this.workoutSessions?.[position - 1];
  if (session === undefined) {
    throw new Error(`Нет сессии ${position}`);
  }

  return session;
}

async function saveCompletedWorkoutSessions(
  this: ApiWorld,
  request: () => Promise<CompletedWorkoutSessionsResponse>
): Promise<void> {
  try {
    const response = await request();
    this.completedWorkoutSessions = response.workoutSessions;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
}

Given(
  'у второго клиента есть завершённая тренировка с тегом {string}',
  async function (this: ApiWorld, splitTag: string) {
    this.secondaryClient ??= await createClient({ name: 'Борис' });
    const created = await createWorkoutSession(this.secondaryClient.id, { splitTag });
    await completeWorkoutSession(this.secondaryClient.id, created.workoutSession.id);
  }
);

When('я запрашиваю список завершённых тренировок через API', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  await saveCompletedWorkoutSessions.call(this, () => listCompletedWorkoutSessions(clientId));
});

When(
  'я запрашиваю список завершённых тренировок через API с тегом {string}',
  async function (this: ApiWorld, splitTag: string) {
    const clientId = requireClient.call(this);
    await saveCompletedWorkoutSessions.call(this, () => listCompletedWorkoutSessions(clientId, splitTag));
  }
);

When(
  'я запрашиваю список завершённых тренировок через API с тегами {string} и {string}',
  async function (this: ApiWorld, firstSplitTag: string, secondSplitTag: string) {
    const clientId = requireClient.call(this);
    await saveCompletedWorkoutSessions.call(this, () =>
      listCompletedWorkoutSessionsWithRepeatedTag(clientId, [firstSplitTag, secondSplitTag])
    );
  }
);

When('я запрашиваю список завершённых тренировок через API от имени другого тренера', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  await saveCompletedWorkoutSessions.call(this, () => listCompletedWorkoutSessionsForTrainer(clientId));
});

When('я запрашиваю список завершённых тренировок через API без авторизации', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  await saveCompletedWorkoutSessions.call(this, () => listCompletedWorkoutSessionsWithoutAuth(clientId));
});

Then('список завершённых тренировок через API содержит сессии {string}', function (this: ApiWorld, positions: string) {
  const expected = positions.split(',').map(position => requireSessionAt.call(this, Number(position.trim())));

  expect(this.lastError).toBeUndefined();
  expect(this.completedWorkoutSessions?.map(session => session.id)).toEqual(expected.map(session => session.id));
  expect(
    this.completedWorkoutSessions?.map(session => ({ splitTag: session.splitTag, completedAt: session.completedAt }))
  ).toEqual(expected.map(session => ({ splitTag: session.splitTag, completedAt: session.completedAt })));
});

Then('список завершённых тренировок через API пуст', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.completedWorkoutSessions).toEqual([]);
});

Then(
  'сводка сессии {int} в списке завершённых тренировок: упражнений {int}, подходов {int}, объём {float} кг',
  function (this: ApiWorld, position: number, exerciseCount: number, setCount: number, volumeKg: number) {
    const session = requireSessionAt.call(this, position);

    expect(this.lastError).toBeUndefined();
    expect(this.completedWorkoutSessions?.find(item => item.id === session.id)).toEqual({
      id: session.id,
      splitTag: session.splitTag,
      completedAt: session.completedAt,
      exerciseCount,
      setCount,
      volumeKg
    });
  }
);

async function requestCancel(this: ApiWorld, cancel: () => Promise<number>): Promise<void> {
  try {
    this.cancelStatus = await cancel();
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
}

Given('тренировка отменена через API', async function (this: ApiWorld) {
  await cancelWorkoutSession(requireClient.call(this), requireSessionId.call(this));
});

Given(
  'в тренировке через API сохранён подход упражнения плана с повторами {int} и весом {float}',
  async function (this: ApiWorld, reps: number, weightKg: number) {
    const exerciseId = this.plan?.exercises[0]?.exerciseId;
    if (exerciseId === undefined) {
      throw new Error('Нет упражнения плана для сохранения подхода');
    }

    const response = await updateWorkoutSession(requireClient.call(this), requireSessionId.call(this), {
      exercises: [{ exerciseId, sets: [toSetInput({ reps, weightKg })] }]
    });
    this.workoutSession = response.workoutSession;
  }
);

When('я отменяю тренировку через API', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  const sessionId = requireSessionId.call(this);
  await requestCancel.call(this, () => cancelWorkoutSession(clientId, sessionId));
});

When('я отменяю тренировку через API от имени другого тренера', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  const sessionId = requireSessionId.call(this);
  await requestCancel.call(this, () => cancelWorkoutSessionForTrainer(clientId, sessionId));
});

When('я отменяю тренировку через API без авторизации', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  const sessionId = requireSessionId.call(this);
  await requestCancel.call(this, () => cancelWorkoutSessionWithoutAuth(clientId, sessionId));
});

Then('API возвращает 204', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.cancelStatus).toBe(204);
});

Then('тренировка не найдена', async function (this: ApiWorld) {
  await expect(getWorkoutSession(requireClient.call(this), requireSessionId.call(this))).rejects.toMatchObject({
    status: 404,
    body: { error: 'not_found' }
  });
});

Then('у клиента нет активной тренировки', async function (this: ApiWorld) {
  const response = await getActiveWorkoutSession(requireClient.call(this));
  expect(response.workoutSession).toBeNull();
});

Then('список активных тренировок через API не содержит отменённую сессию', async function (this: ApiWorld) {
  const sessionId = requireSessionId.call(this);
  const response = await listActiveWorkoutSessions();
  expect(response.workoutSessions.map(session => session.id)).not.toContain(sessionId);
});

Then('у первого тренера есть активная тренировка', async function (this: ApiWorld) {
  const sessionId = requireSessionId.call(this);
  const response = await getActiveWorkoutSession(requireClient.call(this));
  expect(response.workoutSession?.id).toBe(sessionId);
});

Then('последняя завершённая тренировка клиента через API — эта тренировка', async function (this: ApiWorld) {
  const sessionId = requireSessionId.call(this);
  const response = await getLatestCompletedWorkoutSession(requireClient.call(this));
  expect(response.workoutSession?.id).toBe(sessionId);
});

Then('новая тренировка начата с того же плана', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSessions).toHaveLength(2);
  expect(this.workoutSession).toMatchObject({ status: 'in_progress', plannedWorkoutId: this.plan?.id });
  expect(this.workoutSession?.id).not.toBe(this.workoutSessions?.[0]?.id);
});

Then('история упражнения плана через API содержит одну запись с подходами плана', async function (this: ApiWorld) {
  const exercise = this.plan?.exercises[0];
  if (exercise === undefined) {
    throw new Error('Нет упражнения плана для проверки истории');
  }

  const history = await getExerciseHistory(requireClient.call(this), exercise.exerciseId);
  expect(history.entries).toHaveLength(1);
  expect(history.entries[0]?.sessionId).toBe(requireSessionId.call(this));
  expect(history.entries[0]?.sets).toEqual(toWeightRepsSets(exercise.sets));
});

function requireExerciseByName(this: ApiWorld, name: string): { readonly id: string; readonly name: string } {
  const exercise = this.exercises?.find(item => item.name === name);
  if (exercise === undefined) {
    throw new Error(`Нет упражнения «${name}»`);
  }

  return exercise;
}

function requireWorkoutSession(this: ApiWorld): WorkoutSession {
  if (this.workoutSession === undefined) {
    throw new Error('Нет тренировки для операции с подходами');
  }

  return this.workoutSession;
}

function requireSessionSet(session: WorkoutSession, exerciseName: string, setPosition: number): WorkoutSessionSet {
  const exercise = session.exercises.find(item => item.exerciseName === exerciseName);
  const set = exercise?.sets[setPosition - 1];
  if (set === undefined) {
    throw new Error(`Нет подхода ${setPosition} упражнения «${exerciseName}» в тренировке`);
  }

  return set;
}

async function saveFacts(this: ApiWorld, payload: UpdateWorkoutSessionRequest): Promise<void> {
  try {
    const response = await updateWorkoutSession(requireClient.call(this), requireSessionId.call(this), payload);
    this.workoutSession = response.workoutSession;
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
}

/** Цель вида «8×80.5» или «—» без цели. */
function formatTarget(target: WorkoutSessionSetTarget | null): string {
  return target === null ? '—' : formatSet(target);
}

Given('у клиента есть план {string}', async function (this: ApiWorld, planText: string) {
  const exercises = parsePlanText(planText).map(({ name, sets }) => ({
    exerciseId: requireExerciseByName.call(this, name).id,
    sets: sets.map(set => toSetInput(set))
  }));

  this.plan = await createPlan(requireClient.call(this), { plannedDate: '2099-12-30', splitTag: 'ноги', exercises });
});

Given(
  'существует упражнение для сессии {string} с мерой {string}',
  async function (this: ApiWorld, name: string, measureId: string) {
    const exercise = await createExercise({ name, measures: [{ id: measureId }] });
    this.exercises = [...(this.exercises ?? []), exercise];
  }
);

Given('у клиента есть план с подходами:', async function (this: ApiWorld, table: DataTable) {
  const exercises = parseExerciseRows(table.hashes(), this.exercises ?? []);
  this.plan = await createPlan(requireClient.call(this), { plannedDate: '2099-12-30', splitTag: 'ноги', exercises });
});

Given('я сохраняю через API выполненные подходы:', async function (this: ApiWorld, table: DataTable) {
  await saveFacts.call(this, { exercises: parseExerciseRows(table.hashes(), this.exercises ?? []) });
  expect(this.lastError).toBeUndefined();
});

Given('у второго клиента начата тренировка с плана через API', async function (this: ApiWorld) {
  if (this.secondaryClient === undefined || this.secondaryPlan === undefined) {
    throw new Error('Нет второго клиента и плана');
  }

  const response = await createWorkoutSession(this.secondaryClient.id, { plannedWorkoutId: this.secondaryPlan.id });
  this.secondaryWorkoutSession = response.workoutSession;
});

When('я отмечаю все подходы тренировки выполненными через API', async function (this: ApiWorld) {
  const response = await markAllWorkoutSetsDone(requireClient.call(this), requireSessionId.call(this));
  this.workoutSession = response.workoutSession;
});

When('я сохраняю через API состояния подходов:', async function (this: ApiWorld, table: DataTable) {
  const statuses = new Map(
    table.hashes().map(row => [`${row['упражнение'] ?? ''}/${row['подход'] ?? ''}`, row['состояние'] ?? ''])
  );
  const payload = toUpdateWorkoutSessionRequest(requireWorkoutSession.call(this), (set, exerciseName, setPosition) => {
    const status = statuses.get(`${exerciseName}/${setPosition + 1}`);
    return status === undefined ? set : { ...set, status: status as WorkoutSessionSetStatus };
  });

  await saveFacts.call(this, payload);
});

When(
  'я сохраняю через API состояния подходов по номеру упражнения:',
  async function (this: ApiWorld, table: DataTable) {
    const statuses = new Map(
      table.hashes().map(row => [`${row['номер'] ?? ''}/${row['подход'] ?? ''}`, row['состояние'] ?? ''])
    );
    const payload = toUpdateWorkoutSessionRequest(
      requireWorkoutSession.call(this),
      (set, _exerciseName, setPosition, exercisePosition) => {
        const status = statuses.get(`${exercisePosition + 1}/${setPosition + 1}`);
        return status === undefined ? set : { ...set, status: status as WorkoutSessionSetStatus };
      }
    );

    await saveFacts.call(this, payload);
  }
);

When(
  'я сохраняю через API подход {int} упражнения {string} как {string} в состоянии {string}',
  async function (this: ApiWorld, setPosition: number, exerciseName: string, setText: string, status: string) {
    const { values } = toSetInput(parseWeightRepsSet(setText));
    const payload = toUpdateWorkoutSessionRequest(requireWorkoutSession.call(this), (set, name, position) =>
      name === exerciseName && position === setPosition - 1
        ? { ...set, values, status: status as WorkoutSessionSetStatus }
        : set
    );

    await saveFacts.call(this, payload);
  }
);

When(
  'я сохраняю через API упражнение {string} с подходом {string} без id и без состояния',
  async function (this: ApiWorld, exerciseName: string, setText: string) {
    await saveFacts.call(this, {
      exercises: [
        {
          exerciseId: requireExerciseByName.call(this, exerciseName).id,
          sets: [toSetInput(parseWeightRepsSet(setText))]
        }
      ]
    });
  }
);

When(
  'я сохраняю через API упражнение {string} с подходом {string} без id в состоянии {string}',
  async function (this: ApiWorld, exerciseName: string, setText: string, status: string) {
    await saveFacts.call(this, {
      exercises: [
        {
          exerciseId: requireExerciseByName.call(this, exerciseName).id,
          sets: [{ ...toSetInput(parseWeightRepsSet(setText)), status: status as WorkoutSessionSetStatus }]
        }
      ]
    });
  }
);

When(
  'я сохраняю через API подход {int} упражнения {string} дважды с одним id',
  async function (this: ApiWorld, setPosition: number, exerciseName: string) {
    const session = requireWorkoutSession.call(this);
    const duplicated = requireSessionSet(session, exerciseName, setPosition);
    const payload = toUpdateWorkoutSessionRequest(session);
    await saveFacts.call(this, {
      exercises: payload.exercises.map((exercise, index) =>
        session.exercises[index]?.exerciseName === exerciseName
          ? {
              ...exercise,
              sets: [...exercise.sets, { id: duplicated.id, values: toSetValueInputs(duplicated) }]
            }
          : exercise
      )
    });
  }
);

When(
  'я сохраняю через API упражнение {string} с подходом, у которого id подхода {int} упражнения {string}',
  async function (this: ApiWorld, targetExerciseName: string, setPosition: number, sourceExerciseName: string) {
    const session = requireWorkoutSession.call(this);
    const moved = requireSessionSet(session, sourceExerciseName, setPosition);
    const payload = toUpdateWorkoutSessionRequest(session);
    // Подход переносится: в исходном упражнении его нет, чтобы сработала проверка упражнения, а не повтора id.
    await saveFacts.call(this, {
      exercises: payload.exercises.map((exercise, index) => {
        const name = session.exercises[index]?.exerciseName;
        if (name === sourceExerciseName) {
          return { ...exercise, sets: exercise.sets.filter(set => set.id !== moved.id) };
        }

        return name === targetExerciseName
          ? { ...exercise, sets: [...exercise.sets, { id: moved.id, values: toSetValueInputs(moved) }] }
          : exercise;
      })
    });
  }
);

When(
  'я сохраняю через API подход {int} упражнения {string} с id подхода {int} тренировки второго клиента',
  async function (this: ApiWorld, setPosition: number, exerciseName: string, foreignSetPosition: number) {
    if (this.secondaryWorkoutSession === undefined) {
      throw new Error('Нет тренировки второго клиента');
    }

    const foreign = requireSessionSet(this.secondaryWorkoutSession, exerciseName, foreignSetPosition);
    const payload = toUpdateWorkoutSessionRequest(requireWorkoutSession.call(this), (set, name, position) =>
      name === exerciseName && position === setPosition - 1 ? { ...set, id: foreign.id } : set
    );

    await saveFacts.call(this, payload);
  }
);

Then('подходы упражнения {string} в тренировке:', function (this: ApiWorld, exerciseName: string, table: DataTable) {
  expect(this.lastError).toBeUndefined();
  const exercise = requireWorkoutSession.call(this).exercises.find(item => item.exerciseName === exerciseName);
  expect(exercise).toBeDefined();
  for (const set of exercise?.sets ?? []) {
    expect(set.id).toEqual(expect.stringMatching(/\S/));
  }

  expect(
    exercise?.sets.map(set => ({
      подход: formatSet(set),
      состояние: set.status,
      цель: formatTarget(set.target)
    }))
  ).toEqual(table.hashes());
});

Then('подходы тренировки через API не изменились', async function (this: ApiWorld) {
  const before = requireWorkoutSession.call(this);
  const response = await getWorkoutSession(requireClient.call(this), before.id);
  expect(response.workoutSession.exercises).toEqual(before.exercises);
});

Then('тренировка через API в процессе', async function (this: ApiWorld) {
  const response = await getWorkoutSession(requireClient.call(this), requireSessionId.call(this));
  expect(response.workoutSession.status).toBe('in_progress');
  expect(response.workoutSession.completedAt).toBeUndefined();
});

async function readCompletedSessions(this: ApiWorld): Promise<readonly WorkoutSession[]> {
  const clientId = requireClient.call(this);
  const byId = await getWorkoutSession(clientId, requireSessionId.call(this));
  const latest = await getLatestCompletedWorkoutSession(clientId);
  expect(latest.workoutSession?.id).toBe(byId.workoutSession.id);
  return latest.workoutSession === null ? [byId.workoutSession] : [byId.workoutSession, latest.workoutSession];
}

Then(
  'завершённая тренировка через API содержит у {string} только подходы {string}',
  async function (this: ApiWorld, exerciseName: string, setsText: string) {
    const expected = setsText.split(',').map(set => set.trim());
    for (const session of await readCompletedSessions.call(this)) {
      expect(session.status).toBe('completed');
      const exercise = session.exercises.find(item => item.exerciseName === exerciseName);
      expect(exercise?.sets.map(set => formatSet(set))).toEqual(expected);
      expect(exercise?.sets.map(set => set.status)).toEqual(expected.map(() => 'done'));
    }
  }
);

Then(
  'завершённая тренировка через API содержит {string} без подходов',
  async function (this: ApiWorld, exerciseName: string) {
    for (const session of await readCompletedSessions.call(this)) {
      const exercise = session.exercises.find(item => item.exerciseName === exerciseName);
      expect(exercise).toBeDefined();
      expect(exercise?.sets).toEqual([]);
    }
  }
);

Then(
  'в завершённой тренировке через API нет упражнения {string}',
  async function (this: ApiWorld, exerciseName: string) {
    for (const session of await readCompletedSessions.call(this)) {
      expect(session.status).toBe('completed');
      expect(session.exercises.map(item => item.exerciseName)).not.toContain(exerciseName);
    }
  }
);

// Упражнения по порядку; «—» в «убрано раньше» — поля `removedBefore` в ответе нет.
Then('завершённая тренировка через API содержит упражнения:', async function (this: ApiWorld, table: DataTable) {
  for (const session of await readCompletedSessions.call(this)) {
    expect(session.status).toBe('completed');
    expect(
      session.exercises.map(exercise => ({
        упражнение: exercise.exerciseName,
        подходы: exercise.sets.map(set => formatSet(set)).join(', '),
        'убрано раньше': exercise.removedBefore === undefined ? '—' : String(exercise.removedBefore)
      }))
    ).toEqual(table.hashes());
  }
});
