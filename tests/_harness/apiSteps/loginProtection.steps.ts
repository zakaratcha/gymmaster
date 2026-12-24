import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { ApiError } from '../../../src/services/api/api.models';
import type { AuthResult } from '../../../src/services/auth/auth.models';
import { requireScenarioTrainer } from '../commands/admin/scenarioTrainer';
import { rememberGhostEmail, requireGhostEmail } from '../commands/auth/ghostAccounts';
import {
  failGhostLogins,
  failLoginsFromAddress,
  failScenarioTrainerLogins,
  loginFromAddress,
  loginScenarioTrainerConcurrently,
  loginScenarioTrainerFromAddress,
  loginScenarioTrainerWithSpoofedAddress,
  loginWithJsonFromAddress
} from '../commands/auth/loginFromAddress';
import { assignSameNetwork, DEFAULT_ADDRESS_ALIAS, scenarioAddress } from '../commands/auth/scenarioAddresses';
import { type RawHttpResponse, sendRawRequest } from '../commands/httpContract/rawRequest';
import { getBaseUrl } from '../config/env';
import { readApiErrorMessage } from '../utils/apiError';
import type { ApiWorld } from '../world.api';

async function recordLogin(this: ApiWorld, login: () => Promise<AuthResult>): Promise<void> {
  try {
    const result = await login();
    this.authResult = result;
    this.authResults = [...(this.authResults ?? []), result];
    this.lastError = undefined;
  } catch (error) {
    if (!(error instanceof ApiError)) {
      throw error;
    }

    this.authResult = undefined;
    this.lastError = error;
  }
}

const JSON_CONTENT_TYPE = 'application/json; charset=utf-8';

/** Вход сырым запросом с адреса сценария: тело строкой как есть или без тела. */
async function loginRawFromAddress(alias: string, rawBody?: string): Promise<RawHttpResponse> {
  return await sendRawRequest({
    baseUrl: getBaseUrl(),
    method: 'POST',
    path: '/api/login',
    headers: { 'X-Forwarded-For': scenarioAddress(alias) },
    rawBody
  });
}

Given('выполнено {int} входов в созданную учётку с паролем {string}', async function (times: number, password: string) {
  await failScenarioTrainerLogins(DEFAULT_ADDRESS_ALIAS, times, password);
});

Given(
  'выполнено {int} входов в созданную учётку с паролем {string} с адреса {word}',
  async function (times: number, password: string, alias: string) {
    await failScenarioTrainerLogins(alias, times, password);
  }
);

Given(
  'с адреса {word} выполнено {int} входов с паролем {string} в разные несуществующие учётки',
  async function (alias: string, times: number, password: string) {
    await failGhostLogins(alias, times, password);
  }
);

Given(
  String.raw`адреса IPv6 {word}, {word} и {word} принадлежат одной сети \/64`,
  function (first: string, second: string, third: string) {
    assignSameNetwork([first, second, third]);
  }
);

Given(
  'вход в созданную учётку ограничен после {int} входов с паролем {string}',
  async function (times: number, password: string) {
    await failScenarioTrainerLogins(DEFAULT_ADDRESS_ALIAS, times, password);

    try {
      await loginScenarioTrainerFromAddress(DEFAULT_ADDRESS_ALIAS, password);
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) {
        return;
      }
      throw error;
    }

    throw new Error('Вход в созданную учётку не ограничен');
  }
);

Given('выполнен вход в созданную учётку с паролем {string}', async function (password: string) {
  const result = await loginScenarioTrainerFromAddress(DEFAULT_ADDRESS_ALIAS, password);
  if (!result.ok) {
    throw new Error(`Вход в созданную учётку не выполнен: ${result.error}`);
  }
});

Given('учётки с уникальным email ghost-<уникальный>@local нет', function () {
  rememberGhostEmail();
});

Given('выполнено {int} входов с этим email и паролем {string}', async function (times: number, password: string) {
  const email = requireGhostEmail();
  await failLoginsFromAddress(DEFAULT_ADDRESS_ALIAS, times, password, () => email);
});

When('выполняется вход в созданную учётку с паролем {string}', async function (this: ApiWorld, password: string) {
  await recordLogin.call(this, () => loginScenarioTrainerFromAddress(DEFAULT_ADDRESS_ALIAS, password));
});

When(
  'с адреса {word} выполняется вход в созданную учётку с паролем {string}',
  async function (this: ApiWorld, alias: string, password: string) {
    await recordLogin.call(this, () => loginScenarioTrainerFromAddress(alias, password));
  }
);

When(
  'с адреса {word} через прокси с подменённым адресом {word} выполняется вход в созданную учётку с паролем {string}',
  async function (this: ApiWorld, alias: string, spoofedAlias: string, password: string) {
    await recordLogin.call(this, () => loginScenarioTrainerWithSpoofedAddress(alias, spoofedAlias, password));
  }
);

When(
  'с адреса {word} выполняется вход в созданную учётку с email в верхнем регистре и с пробелами по краям и паролем {string}',
  async function (this: ApiWorld, alias: string, password: string) {
    const email = `  ${requireScenarioTrainer().email.toUpperCase()}  `;
    await recordLogin.call(this, () => loginFromAddress(alias, email, password));
  }
);

When(
  'выполняется вход в созданную учётку с паролем {string} сырым запросом',
  async function (this: ApiWorld, password: string) {
    const { email } = requireScenarioTrainer();
    this.httpResponse = await loginRawFromAddress(DEFAULT_ADDRESS_ALIAS, JSON.stringify({ email, password }));
  }
);

When('выполняется вход с этим email и паролем {string}', async function (this: ApiWorld, password: string) {
  await recordLogin.call(this, () => loginFromAddress(DEFAULT_ADDRESS_ALIAS, requireGhostEmail(), password));
});

When(
  'с адреса {word} выполняется вход с этим email и паролем {string}',
  async function (this: ApiWorld, alias: string, password: string) {
    await recordLogin.call(this, () => loginFromAddress(alias, requireGhostEmail(), password));
  }
);

When(
  'с адреса {word} выполняется вход с email {string} и паролем {string}',
  async function (this: ApiWorld, alias: string, email: string, password: string) {
    await recordLogin.call(this, () => loginFromAddress(alias, email, password));
  }
);

When('с адреса {word} выполняется вход с телом JSON:', async function (this: ApiWorld, alias: string, json: string) {
  await recordLogin.call(this, () => loginWithJsonFromAddress(alias, json));
});

When('с адреса {word} выполняется вход без тела', async function (this: ApiWorld, alias: string) {
  this.httpResponse = await loginRawFromAddress(alias);
});

When(
  'с адреса {word} выполняется вход с сырым телом {string}',
  async function (this: ApiWorld, alias: string, rawBody: string) {
    this.httpResponse = await loginRawFromAddress(alias, rawBody);
  }
);

Then('ответ входа — 200 ровно с телом {string}', function (this: ApiWorld, body: string) {
  const response = this.httpResponse;
  if (response === undefined) {
    throw new Error('В сценарии не было сырого входа');
  }

  expect(response.status, response.text).toBe(200);
  expect(response.headers.get('content-type')).toBe(JSON_CONTENT_TYPE);
  expect(response.text).toBe(body);
});

Then('оба входа через API неуспешны с ошибкой {string}', function (this: ApiWorld, error: string) {
  expect(this.lastError).toBeUndefined();
  expect(this.authResults?.slice(-2)).toEqual([
    { ok: false, error },
    { ok: false, error }
  ]);
});

When(
  'с адреса {word} одновременно выполняется {int} входов в неё с паролем {string}',
  async function (this: ApiWorld, alias: string, times: number, password: string) {
    this.loginOutcomes = await loginScenarioTrainerConcurrently(alias, times, password);
  }
);

Then('{int} входов отклоняются с ошибкой {string}', function (this: ApiWorld, times: number, error: string) {
  const rejected = (this.loginOutcomes ?? []).filter(
    outcome => !(outcome instanceof ApiError) && !outcome.ok && outcome.error === error
  );
  expect(rejected).toHaveLength(times);
});

Then('один вход отклоняется ошибкой 429 с текстом {string}', function (this: ApiWorld, message: string) {
  const limited = (this.loginOutcomes ?? []).filter(outcome => outcome instanceof ApiError);
  expect(limited.map(error => [error.status, readApiErrorMessage(error.body)])).toEqual([[429, message]]);
});
