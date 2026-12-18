import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { ApiError } from '../../../src/services/api/api.models';
import { splitTagsClient } from '../../../src/services/splitTags/splitTags.client';
import type {
  AddSplitTagRequest,
  RenameSplitTagRequest,
  SplitTagsResponse,
  SplitTagUsageResponse
} from '../../../src/services/splitTags/splitTags.models';
import { createClient } from '../commands/clients/createClient';
import { findClientByName } from '../commands/clients/findClientByName';
import { createPlan, getPlan } from '../commands/plans/plans';
import { requestAsAdmin } from '../commands/requestAs';
import {
  addSplitTag,
  addSplitTagForTrainer,
  deleteSplitTag,
  deleteSplitTagForTrainer,
  deleteSplitTagWithoutTagParam,
  getSplitTagUsage,
  getSplitTagUsageForTrainer,
  getSplitTagUsageWithoutTagParam,
  listSplitTags,
  listSplitTagsForTrainer,
  listSplitTagsWithoutAuth,
  renameSplitTag,
  renameSplitTagForTrainer,
  renameSplitTagWithoutTagParam
} from '../commands/splitTags/splitTags';
import {
  completeWorkoutSession,
  createWorkoutSession,
  getWorkoutSession
} from '../commands/workoutSessions/workoutSessions';
import { toSetInput } from '../utils/setValues';
import type { ApiWorld } from '../world.api';

const MISSING_CLIENT_ID = '00000000-0000-0000-0000-000000000000';
/** Разрешение времени завершения: следующая тренировка завершается заметно позже предыдущей. */
const COMPLETED_AT_RESOLUTION_MS = 10;

function parseTags(value: string): readonly string[] {
  return value.split(',').map(tag => tag.trim());
}

function requireClient(this: ApiWorld): string {
  if (this.client === undefined) {
    throw new Error('Нет клиента для операции с пулом тегов');
  }

  return this.client.id;
}

async function requestSplitTags(this: ApiWorld, request: () => Promise<readonly string[]>): Promise<void> {
  try {
    this.splitTags = await request();
    this.lastError = undefined;
  } catch (error) {
    this.splitTags = undefined;
    if (!(error instanceof ApiError)) {
      throw error;
    }

    this.lastError = error;
  }
}

async function requestSplitTagUsage(this: ApiWorld, request: () => Promise<SplitTagUsageResponse>): Promise<void> {
  try {
    this.splitTagUsage = await request();
    this.lastError = undefined;
  } catch (error) {
    this.splitTagUsage = undefined;
    if (!(error instanceof ApiError)) {
      throw error;
    }

    this.lastError = error;
  }
}

function requireExerciseId(this: ApiWorld): string {
  if (this.exercise === undefined) {
    throw new Error('Нет упражнения для создания плана');
  }

  return this.exercise.id;
}

Given('в пул тегов клиента добавлен тег {string}', async function (this: ApiWorld, tag: string) {
  await addSplitTag(requireClient.call(this), tag);
});

Given('в пул тегов клиента добавлены теги {string}', async function (this: ApiWorld, tags: string) {
  const clientId = requireClient.call(this);
  for (const tag of parseTags(tags)) {
    await addSplitTag(clientId, tag);
  }
});

Given('из пула тегов клиента удалён тег {string}', async function (this: ApiWorld, tag: string) {
  await deleteSplitTag(requireClient.call(this), tag);
});

Given('у клиента есть завершённая тренировка с тегом {string}', async function (this: ApiWorld, splitTag: string) {
  const clientId = requireClient.call(this);
  if ((this.workoutSessions ?? []).length > 0) {
    await new Promise(resolve => {
      setTimeout(resolve, COMPLETED_AT_RESOLUTION_MS);
    });
  }

  const created = await createWorkoutSession(clientId, { splitTag });
  const { workoutSession: completed } = await completeWorkoutSession(clientId, created.workoutSession.id);
  this.workoutSession = completed;
  this.workoutSessions = [...(this.workoutSessions ?? []), completed];
});

Given(
  'у другого клиента того же тренера есть план с тегом {string}',
  async function (this: ApiWorld, splitTag: string) {
    this.secondaryClient ??= await createClient({ name: 'Борис' });
    this.secondaryPlan = await createPlan(this.secondaryClient.id, {
      plannedDate: '2099-12-31',
      splitTag,
      exercises: [{ exerciseId: requireExerciseId.call(this), sets: [toSetInput({ reps: 8, weightKg: 80 })] }]
    });
  }
);

Given('в пул тегов клиента {string} добавлены теги {string}', async function (clientName: string, tags: string) {
  const client = await findClientByName(clientName);
  for (const tag of parseTags(tags)) {
    await addSplitTag(client.id, tag);
  }
});

When('я запрашиваю пул тегов клиента через API', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  await requestSplitTags.call(this, () => listSplitTags(clientId));
});

When('я запрашиваю пул тегов клиента через API от имени другого тренера', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  await requestSplitTags.call(this, () => listSplitTagsForTrainer(clientId));
});

When('я запрашиваю пул тегов клиента через API без авторизации', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  await requestSplitTags.call(this, () => listSplitTagsWithoutAuth(clientId));
});

When('я запрашиваю пул тегов несуществующего клиента через API', async function (this: ApiWorld) {
  await requestSplitTags.call(this, () => listSplitTags(MISSING_CLIENT_ID));
});

When('я добавляю в пул тегов клиента через API тег {string}', async function (this: ApiWorld, tag: string) {
  const clientId = requireClient.call(this);
  await requestSplitTags.call(this, () => addSplitTag(clientId, tag));
});

When(
  'я добавляю в пул тегов клиента через API тег {string} от имени другого тренера',
  async function (this: ApiWorld, tag: string) {
    const clientId = requireClient.call(this);
    await requestSplitTags.call(this, () => addSplitTagForTrainer(clientId, tag));
  }
);

When(
  'я добавляю в пул тегов несуществующего клиента через API тег {string}',
  async function (this: ApiWorld, tag: string) {
    await requestSplitTags.call(this, () => addSplitTag(MISSING_CLIENT_ID, tag));
  }
);

When('я добавляю в пул тегов клиента через API с телом JSON:', async function (this: ApiWorld, json: string) {
  const clientId = requireClient.call(this);
  const payload = JSON.parse(json) as AddSplitTagRequest;
  await requestSplitTags.call(this, async () => {
    const response = await requestAsAdmin<SplitTagsResponse, [string, AddSplitTagRequest]>(
      splitTagsClient.add,
      clientId,
      payload
    );
    return response.splitTags;
  });
});

When(
  'я переименовываю тег {string} в {string} через API',
  async function (this: ApiWorld, tag: string, newTag: string) {
    const clientId = requireClient.call(this);
    await requestSplitTags.call(this, () => renameSplitTag(clientId, tag, newTag));
  }
);

When(
  'я переименовываю тег {string} в {string} через API от имени другого тренера',
  async function (this: ApiWorld, tag: string, newTag: string) {
    const clientId = requireClient.call(this);
    await requestSplitTags.call(this, () => renameSplitTagForTrainer(clientId, tag, newTag));
  }
);

When(
  'я переименовываю тег {string} в {string} у несуществующего клиента через API',
  async function (this: ApiWorld, tag: string, newTag: string) {
    await requestSplitTags.call(this, () => renameSplitTag(MISSING_CLIENT_ID, tag, newTag));
  }
);

When('я переименовываю тег без параметра tag через API', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  await requestSplitTags.call(this, async () => {
    const { splitTags } = await renameSplitTagWithoutTagParam(clientId, 'ноги');
    return splitTags;
  });
});

When(
  'я переименовываю тег {string} через API с телом JSON:',
  async function (this: ApiWorld, tag: string, json: string) {
    const clientId = requireClient.call(this);
    const payload = JSON.parse(json) as RenameSplitTagRequest;
    await requestSplitTags.call(this, async () => {
      const response = await requestAsAdmin<SplitTagsResponse, [string, string, RenameSplitTagRequest]>(
        splitTagsClient.rename,
        clientId,
        tag,
        payload
      );
      return response.splitTags;
    });
  }
);

When('я удаляю тег {string} из пула клиента через API', async function (this: ApiWorld, tag: string) {
  const clientId = requireClient.call(this);
  await requestSplitTags.call(this, () => deleteSplitTag(clientId, tag));
});

When(
  'я удаляю тег {string} из пула клиента через API от имени другого тренера',
  async function (this: ApiWorld, tag: string) {
    const clientId = requireClient.call(this);
    await requestSplitTags.call(this, () => deleteSplitTagForTrainer(clientId, tag));
  }
);

When('я удаляю тег {string} из пула несуществующего клиента через API', async function (this: ApiWorld, tag: string) {
  await requestSplitTags.call(this, () => deleteSplitTag(MISSING_CLIENT_ID, tag));
});

When('я удаляю тег из пула клиента без параметра tag через API', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  await requestSplitTags.call(this, async () => {
    const { splitTags } = await deleteSplitTagWithoutTagParam(clientId);
    return splitTags;
  });
});

When('я запрашиваю использование тега {string} через API', async function (this: ApiWorld, tag: string) {
  const clientId = requireClient.call(this);
  await requestSplitTagUsage.call(this, () => getSplitTagUsage(clientId, tag));
});

When(
  'я запрашиваю использование тега {string} через API от имени другого тренера',
  async function (this: ApiWorld, tag: string) {
    const clientId = requireClient.call(this);
    await requestSplitTagUsage.call(this, () => getSplitTagUsageForTrainer(clientId, tag));
  }
);

When(
  'я запрашиваю использование тега {string} несуществующего клиента через API',
  async function (this: ApiWorld, tag: string) {
    await requestSplitTagUsage.call(this, () => getSplitTagUsage(MISSING_CLIENT_ID, tag));
  }
);

When('я запрашиваю использование тега без параметра tag через API', async function (this: ApiWorld) {
  const clientId = requireClient.call(this);
  await requestSplitTagUsage.call(this, () => getSplitTagUsageWithoutTagParam(clientId));
});

Then(
  'API возвращает использование тега: планов {int}, тренировок {int}',
  function (this: ApiWorld, planCount: number, workoutSessionCount: number) {
    expect(this.lastError).toBeUndefined();
    expect(this.splitTagUsage).toEqual({ planCount, workoutSessionCount });
  }
);

Then('план клиента имеет тег {string}', async function (this: ApiWorld, splitTag: string) {
  if (this.plan === undefined) {
    throw new Error('Нет плана клиента для проверки тега');
  }

  const plan = await getPlan(requireClient.call(this), this.plan.id);
  expect(plan.splitTag).toBe(splitTag);
});

Then('завершённая тренировка клиента имеет тег {string}', async function (this: ApiWorld, splitTag: string) {
  if (this.workoutSession === undefined) {
    throw new Error('Нет тренировки клиента для проверки тега');
  }

  const { workoutSession } = await getWorkoutSession(requireClient.call(this), this.workoutSession.id);
  expect(workoutSession.status).toBe('completed');
  expect(workoutSession.splitTag).toBe(splitTag);
});

Then('план другого клиента имеет тег {string}', async function (this: ApiWorld, splitTag: string) {
  if (this.secondaryClient === undefined || this.secondaryPlan === undefined) {
    throw new Error('Нет плана другого клиента');
  }

  const plan = await getPlan(this.secondaryClient.id, this.secondaryPlan.id);
  expect(plan.splitTag).toBe(splitTag);
});

Then('пул тегов другого клиента содержит только теги {string}', async function (this: ApiWorld, tags: string) {
  if (this.secondaryClient === undefined) {
    throw new Error('Нет другого клиента');
  }

  expect(await listSplitTags(this.secondaryClient.id)).toEqual(parseTags(tags));
});

Then(
  'прошлая аналогичная тренировка — сессия {int} с тегом {string}',
  function (this: ApiWorld, position: number, splitTag: string) {
    const expected = this.workoutSessions?.[position - 1];
    if (expected === undefined) {
      throw new Error(`Нет сессии ${position}`);
    }

    expect(this.lastError).toBeUndefined();
    expect(this.previousWorkoutSession).toMatchObject({ id: expected.id, status: 'completed', splitTag });
  }
);

Then('API возвращает пустой пул тегов клиента', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  expect(this.splitTags).toEqual([]);
});

Then('API возвращает пул тегов клиента {string}', function (this: ApiWorld, tags: string) {
  expect(this.lastError).toBeUndefined();
  expect(this.splitTags).toEqual(parseTags(tags));
});

Then('пул тегов клиента содержит только теги {string}', async function (this: ApiWorld, tags: string) {
  expect(await listSplitTags(requireClient.call(this))).toEqual(parseTags(tags));
});

Then('пул тегов клиента содержит тег {string}', async function (this: ApiWorld, tag: string) {
  expect(await listSplitTags(requireClient.call(this))).toContain(tag);
});

Then('пул тегов клиента не содержит тег {string}', async function (this: ApiWorld, tag: string) {
  expect(await listSplitTags(requireClient.call(this))).not.toContain(tag);
});

Then('начатая тренировка через API имеет тег {string}', function (this: ApiWorld, splitTag: string) {
  expect(this.lastError).toBeUndefined();
  expect(this.workoutSession?.splitTag).toBe(splitTag);
});
