import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { ApiError } from '../../../src/services/api/api.models';
import { authClient } from '../../../src/services/auth/auth.client';
import { requireScenarioTrainer } from '../commands/admin/scenarioTrainer';
import { ensureUserCookies, resetApiSession } from '../commands/auth/apiSession';
import { readScenarioTrainerWithResponseSession } from '../commands/auth/changePassword';
import { expireScenarioTrainerSessions } from '../commands/auth/expireSession';
import { loginWithJson } from '../commands/auth/loginWithJson';
import { logoutViaApi, logoutWithoutSession } from '../commands/auth/logout';
import { getTestUser, requireTestUser } from '../commands/auth/testUsers';
import { requestAsAdmin, requestWithoutAuth } from '../commands/requestAs';
import type { ApiWorld } from '../world.api';

Given('я авторизован в API как администратор', async function () {
  await ensureUserCookies('Администратор');
});

Given('я авторизован в API как тренер', async function () {
  await ensureUserCookies('Тренер');
});

Given('я не авторизован в API', function () {
  resetApiSession();
});

Given('сессия созданного тренера истекла', async function () {
  await expireScenarioTrainerSessions();
});

When(
  'я вхожу через API с email {string} и паролем {string}',
  async function (this: ApiWorld, email: string, password: string) {
    resetApiSession();
    this.authResult = await authClient.login({ email, password });
    this.lastError = undefined;
  }
);

When('я вхожу через API как администратор', async function (this: ApiWorld) {
  const { email, password } = await getTestUser('Администратор');
  resetApiSession();
  this.authResult = await authClient.login({ email, password });
  this.lastError = undefined;
});

When('я вхожу через API как администратор с паролем {string}', async function (this: ApiWorld, password: string) {
  const { email } = await getTestUser('Администратор');
  resetApiSession();
  this.authResult = await authClient.login({ email, password });
  this.lastError = undefined;
});

When('я запрашиваю текущего пользователя через API', async function (this: ApiWorld) {
  try {
    const response = await requestAsAdmin(authClient.getCurrentUser);
    this.trainer = response.trainer;
    this.lastError = undefined;
  } catch (error) {
    this.trainer = undefined;
    this.lastError = error instanceof ApiError ? error : undefined;
  }
});

When('я запрашиваю текущего пользователя через API без авторизации', async function (this: ApiWorld) {
  try {
    const response = await requestWithoutAuth(authClient.getCurrentUser);
    this.trainer = response.trainer;
    this.lastError = undefined;
  } catch (error) {
    this.trainer = undefined;
    this.lastError = error instanceof ApiError ? error : undefined;
  }
});

When(
  'созданный тренер запрашивает текущего пользователя через API с сессией нового входа',
  async function (this: ApiWorld) {
    try {
      this.latestSessionCurrentUser = { trainer: await readScenarioTrainerWithResponseSession() };
    } catch (error) {
      if (!(error instanceof ApiError)) {
        throw error;
      }

      this.latestSessionCurrentUser = { error };
    }
  }
);

When('я выхожу через API', async function () {
  await logoutViaApi();
});

When('я выхожу через API без сессии', async function () {
  await logoutWithoutSession();
});

When('я вхожу через API с телом JSON:', async function (this: ApiWorld, json: string) {
  this.authResult = await loginWithJson(json);
  this.lastError = undefined;
});

Then('вход через API успешен', function (this: ApiWorld) {
  expect(this.authResult?.ok).toBe(true);
});

Then('вход через API неуспешен с ошибкой {string}', function (this: ApiWorld, error: string) {
  expect(this.authResult?.ok).toBe(false);
  if (this.authResult?.ok === false) {
    expect(this.authResult.error).toBe(error);
  }
});

Then('email текущего пользователя через API — email администратора', function (this: ApiWorld) {
  const { email } = requireTestUser('Администратор');
  expect(this.trainer?.email).toBe(email);
});

Then('запрос текущего пользователя через API с сессией нового входа успешен', function (this: ApiWorld) {
  const { email } = requireScenarioTrainer();
  expect(this.latestSessionCurrentUser?.error).toBeUndefined();
  expect(this.latestSessionCurrentUser?.trainer?.email).toBe(email);
});
