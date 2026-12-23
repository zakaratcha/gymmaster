import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { ApiError } from '../../../src/services/api/api.models';
import { exerciseSeedNames } from '../../../src/services/exercises/exerciseSeed.models';
import { requireForeignClient, requireScenarioTrainer } from '../commands/admin/scenarioTrainer';
import {
  blockOwnTrainerAccount,
  createForeignClient,
  createScenarioTrainerAsAdmin,
  createScenarioTrainerAsRoleless,
  createTrainerAsAdmin,
  listScenarioTrainerClients,
  listScenarioTrainerExercises,
  listTrainersAsAdmin,
  listTrainersAsStoredScenarioTrainer,
  listTrainersAsTrainer,
  listTrainersWithoutAuth,
  readCurrentAdmin,
  resetMissingTrainerPassword,
  resetOwnTrainerPassword,
  resetScenarioTrainerPassword,
  setMissingTrainerStatus,
  setScenarioTrainerStatus
} from '../commands/admin/trainers';
import { loginWithCredentials } from '../commands/auth/apiSession';
import { requireTestUser } from '../commands/auth/testUsers';
import { getClientByIdAsAdmin } from '../commands/clients/getClientById';
import { createScenarioEmail } from '../commands/scenarioAccounts/scenarioAccounts';
import type { ApiWorld } from '../world.api';

/** Пароль учёток, созданных шагом подготовки списка. */
const PREPARED_TRAINER_PASSWORD = 'secret-123';

function capitalize(value: string): string {
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

/** Порядок по кодовым единицам, как сравнение строк `<`: без правил локали. */
function compareCodeUnits(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}

function setApiError(this: ApiWorld, error: unknown): void {
  if (error instanceof ApiError) {
    this.lastError = error;
    return;
  }

  throw error;
}

Given('создана учётка сценария с паролем {string}', async function (password: string) {
  await createScenarioTrainerAsAdmin(password);
});

Given('администратор заблокировал созданную учётку', async function () {
  await setScenarioTrainerStatus('blocked');
});

Given('администратор разблокировал созданную учётку', async function () {
  await setScenarioTrainerStatus('active');
});

Given('администратор сбросил пароль созданной учётки на {string}', async function (password: string) {
  await resetScenarioTrainerPassword(password);
});

Given('созданный тренер авторизован в API с паролем {string}', async function (password: string) {
  const { email } = requireScenarioTrainer();
  const result = await loginWithCredentials(email, password);
  if (!result.ok) {
    throw new Error(result.error);
  }
});

Given(
  'созданы учётки сценария видов {string} и {string}',
  async function (this: ApiWorld, firstKind: string, secondKind: string) {
    const emails: string[] = [];
    for (const kind of [firstKind, secondKind]) {
      const trainer = await createTrainerAsAdmin(createScenarioEmail(kind), PREPARED_TRAINER_PASSWORD);
      emails.push(trainer.email);
    }

    this.preparedTrainerEmails = emails;
  }
);

Given('у второго тренера есть клиент сценария', async function () {
  await createForeignClient();
});

When('я запрашиваю список учёток тренеров через API без авторизации', async function (this: ApiWorld) {
  try {
    const response = await listTrainersWithoutAuth();
    this.adminTrainers = response.trainers;
    this.lastError = undefined;
  } catch (error) {
    this.adminTrainers = undefined;
    setApiError.call(this, error);
  }
});

When('я запрашиваю список учёток тренеров через API от имени тренера без роли', async function (this: ApiWorld) {
  try {
    const response = await listTrainersAsTrainer();
    this.adminTrainers = response.trainers;
    this.lastError = undefined;
  } catch (error) {
    this.adminTrainers = undefined;
    setApiError.call(this, error);
  }
});

When('тренер без роли создаёт учётку сценария с паролем {string}', async function (this: ApiWorld, password: string) {
  try {
    this.adminTrainer = await createScenarioTrainerAsRoleless(password);
    this.lastError = undefined;
  } catch (error) {
    this.adminTrainer = undefined;
    setApiError.call(this, error);
  }
});

When('я создаю учётку сценария через API с паролем {string}', async function (this: ApiWorld, password: string) {
  try {
    this.adminTrainer = await createScenarioTrainerAsAdmin(password);
    this.lastError = undefined;
  } catch (error) {
    this.adminTrainer = undefined;
    setApiError.call(this, error);
  }
});

When(
  'я создаю учётку сценария через API с паролем {string} и ролью platform_admin',
  async function (this: ApiWorld, password: string) {
    try {
      this.adminTrainer = await createScenarioTrainerAsAdmin(password, { roles: ['platform_admin'], admin: 1 });
      this.lastError = undefined;
    } catch (error) {
      this.adminTrainer = undefined;
      setApiError.call(this, error);
    }
  }
);

When(
  'я создаю учётку через API с email учётки сценария с заглавной первой буквой и паролем {string}',
  async function (this: ApiWorld, password: string) {
    const { email } = requireScenarioTrainer();
    try {
      this.adminTrainer = await createTrainerAsAdmin(capitalize(email), password);
      this.lastError = undefined;
    } catch (error) {
      this.adminTrainer = undefined;
      setApiError.call(this, error);
    }
  }
);

When('я вхожу через API как созданный тренер с паролем {string}', async function (this: ApiWorld, password: string) {
  const { email } = requireScenarioTrainer();
  this.authResult = await loginWithCredentials(email, password);
  this.lastError = undefined;
});

When('я запрашиваю список учёток тренеров через API', async function (this: ApiWorld) {
  try {
    const response = await listTrainersAsAdmin();
    this.adminTrainers = response.trainers;
  } catch (error) {
    this.adminTrainers = undefined;
    setApiError.call(this, error);
  }
});

When('я запрашиваю список учёток тренеров через API от имени созданного тренера', async function (this: ApiWorld) {
  try {
    const response = await listTrainersAsStoredScenarioTrainer();
    this.adminTrainers = response.trainers;
    this.lastError = undefined;
  } catch (error) {
    this.adminTrainers = undefined;
    setApiError.call(this, error);
  }
});

When('созданный тренер запрашивает список упражнений через API', async function (this: ApiWorld) {
  try {
    this.exercises = await listScenarioTrainerExercises();
    this.lastError = undefined;
  } catch (error) {
    this.exercises = undefined;
    setApiError.call(this, error);
  }
});

When('созданный тренер запрашивает список упражнений с архивными через API', async function (this: ApiWorld) {
  try {
    this.exercises = await listScenarioTrainerExercises(true);
    this.lastError = undefined;
  } catch (error) {
    this.exercises = undefined;
    setApiError.call(this, error);
  }
});

When('созданный тренер запрашивает список клиентов через API', async function (this: ApiWorld) {
  try {
    this.clients = await listScenarioTrainerClients();
    this.lastError = undefined;
  } catch (error) {
    this.clients = undefined;
    setApiError.call(this, error);
  }
});

When('я блокирую собственную учётку через API', async function (this: ApiWorld) {
  try {
    await blockOwnTrainerAccount();
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я проверяю текущего пользователя через API', async function (this: ApiWorld) {
  this.trainer = await readCurrentAdmin();
});

When('я меняю статус несуществующей учётки на {string}', async function (this: ApiWorld, status: string) {
  if (status !== 'active' && status !== 'blocked') {
    throw new Error(`Неизвестный статус "${status}"`);
  }

  try {
    this.adminTrainer = await setMissingTrainerStatus(status);
    this.lastError = undefined;
  } catch (error) {
    this.adminTrainer = undefined;
    setApiError.call(this, error);
  }
});

When('я сбрасываю пароль собственной учётки на {string} через API', async function (this: ApiWorld, password: string) {
  try {
    await resetOwnTrainerPassword(password);
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

When('я сбрасываю пароль несуществующей учётки на {string}', async function (this: ApiWorld, password: string) {
  try {
    await resetMissingTrainerPassword(password);
    this.lastError = undefined;
  } catch (error) {
    setApiError.call(this, error);
  }
});

/** Сессию администратора не трогает; `lastError` не сбрасывает: отказ сброса проверяется после входа. */
When('я вхожу через API как администратор с его паролем', async function (this: ApiWorld) {
  const { email, password } = requireTestUser('Администратор');
  this.authResult = await loginWithCredentials(email, password);
});

When('я запрашиваю клиента второго тренера по идентификатору через API', async function (this: ApiWorld) {
  const client = requireForeignClient();

  try {
    this.client = await getClientByIdAsAdmin(client.id);
    this.lastError = undefined;
  } catch (error) {
    this.client = undefined;
    setApiError.call(this, error);
  }
});

Then('созданная учётка активна', function (this: ApiWorld) {
  const trainer = requireScenarioTrainer();
  expect(this.lastError).toBeUndefined();
  expect(this.adminTrainer?.email).toBe(trainer.email);
  expect(this.adminTrainer?.status).toBe('active');
});

Then('у вошедшего тренера только роль тренера', function (this: ApiWorld) {
  expect(this.authResult?.ok).toBe(true);
  if (this.authResult?.ok === true) {
    expect(this.authResult.trainer.roles).toEqual(['trainer']);
  }
});

Then('список упражнений через API содержит стартовый набор', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  const names = this.exercises?.map(exercise => exercise.name) ?? [];
  expect(names).toHaveLength(exerciseSeedNames.length);
  for (const name of exerciseSeedNames) {
    expect(names).toContain(name);
  }
});

Then('список учёток через API не содержит email сценария', function (this: ApiWorld) {
  const { email } = requireScenarioTrainer();
  expect(this.adminTrainers?.some(trainer => trainer.email === email)).toBe(false);
});

Then('список учёток через API не содержит email администратора', function (this: ApiWorld) {
  const { email } = requireTestUser('Администратор');
  expect(this.adminTrainers?.some(trainer => trainer.email === email)).toBe(false);
});

Then('в списке через API одна учётка с email учётки сценария', function (this: ApiWorld) {
  const { email } = requireScenarioTrainer();
  const matches = this.adminTrainers?.filter(trainer => trainer.email === email) ?? [];
  expect(matches).toHaveLength(1);
});

Then('текущий пользователь по-прежнему авторизован', function (this: ApiWorld) {
  const { email } = requireTestUser('Администратор');
  expect(this.trainer?.email).toBe(email);
  expect(this.trainer?.status).toBe('active');
});

Then('список клиентов администратора не содержит клиента второго тренера', function (this: ApiWorld) {
  const client = requireForeignClient();
  expect(this.clients?.some(item => item.name === client.name || item.id === client.id)).toBe(false);
});

Then('список учёток через API упорядочен по email', function (this: ApiWorld) {
  expect(this.lastError).toBeUndefined();
  const prepared = this.preparedTrainerEmails;
  if (prepared === undefined) {
    throw new Error('Учётки шага подготовки не создавались');
  }

  const emails = this.adminTrainers?.map(trainer => trainer.email) ?? [];
  const sorted = [...emails];
  sorted.sort(compareCodeUnits);
  expect(emails).toEqual(sorted);
  expect(emails).toEqual(expect.arrayContaining([...prepared]));
});
