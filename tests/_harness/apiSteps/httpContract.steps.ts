import { defineParameterType, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import Database from 'better-sqlite3';

import { buildCookieHeader } from '../../../src/services/api/api.utils';
import type { WorkoutSessionResponse } from '../../../src/services/workoutSessions/workoutSessions.models';
import { createScenarioTrainerEmail, requireScenarioTrainer } from '../commands/admin/scenarioTrainer';
import { ensureUserCookies } from '../commands/auth/apiSession';
import type { TestUsername } from '../commands/auth/testUsers';
import { type RawHttpResponse, sendRawRequest } from '../commands/httpContract/rawRequest';
import { parseRoute, prepareRouteRequest, roleRouteData, type RouteData } from '../commands/httpContract/routeRequests';
import {
  loginScenarioTrainerToDevServer,
  loginScenarioTrainerToProductionServer,
  type ScenarioServerSession
} from '../commands/httpContract/scenarioServerSession';
import { prepareProductionServer } from '../commands/productionServer/productionServer';
import { isClearingSetCookie } from '../commands/productionServer/rawAuth';
import { getBaseUrl } from '../config/env';
import { parseSetCookieAttributes } from '../utils/setCookie';
import type { ApiWorld } from '../world.api';

const JSON_CONTENT_TYPE = 'application/json; charset=utf-8';
/** Срок сессии по умолчанию — 30 дней. */
const SESSION_MAX_AGE_SECONDS = '2592000';
/** Методы, у которых запрос без входа уходит с телом `{}`. */
const BODY_METHODS = new Set(['POST', 'PATCH', 'PUT']);
const DEV_SERVER = 'dev-сервер';
const BYTES_IN_KB = 1024;
/** Строка стека ошибки в выводе Node: `    at …`, у причины ошибки — с большим отступом. */
const STACK_LINE = /^\s+at /;

/** Невалидные тела действий администратора: пароль короче 8 символов или неизвестный статус. */
const INVALID_ADMIN_BODIES: Readonly<Record<string, unknown>> = {
  'POST /api/admin/trainers': { email: 'invalid-contract@scenario.test', password: 'short' },
  'PATCH /api/admin/trainers/missing/status': { status: 'unknown' },
  'PUT /api/admin/trainers/missing/password': { password: 'short' }
};

defineParameterType({
  name: 'роль',
  regexp: /тренер|администратор/,
  transformer: (word: string): TestUsername => (word === 'тренер' ? 'Тренер' : 'Администратор')
});

defineParameterType({
  name: 'сервер',
  regexp: /dev-сервер|прод-сервер/,
  transformer: (word: string): string => word
});

async function roleCookie(role: TestUsername): Promise<string> {
  return buildCookieHeader(await ensureUserCookies(role));
}

function requireHttpResponse(this: ApiWorld): RawHttpResponse {
  if (this.httpResponse === undefined) {
    throw new Error('В сценарии не было сырого HTTP-запроса');
  }

  return this.httpResponse;
}

function parseJsonBody(this: ApiWorld): unknown {
  return JSON.parse(requireHttpResponse.call(this).text);
}

function invalidAdminRequest(route: string): {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
} {
  const body = INVALID_ADMIN_BODIES[route];
  if (body === undefined) {
    throw new Error(`Нет невалидного тела для ${route}`);
  }

  return { ...parseRoute(route), body };
}

async function sendInvalidAdminRequest(role: TestUsername, route: string): Promise<RawHttpResponse> {
  return await sendRawRequest({ baseUrl: getBaseUrl(), cookie: await roleCookie(role), ...invalidAdminRequest(route) });
}

function requireCreatedAccount(this: ApiWorld): ScenarioServerSession {
  if (this.createdAccountBaseUrl === undefined || this.createdAccountCookie === undefined) {
    throw new Error('Учётка сценария не входила в сервер сырым запросом');
  }

  return { baseUrl: this.createdAccountBaseUrl, cookie: this.createdAccountCookie };
}

/** Данные маршрута созданной учётки: только её учётные данные, заполнителей пути нет. */
const createdAccountRouteData: RouteData = {
  placeholder: name => Promise.reject(new Error(`У созданной учётки нет заполнителей: {${name}}`)),
  credentials: () => {
    const { email, password } = requireScenarioTrainer();
    return Promise.resolve({ email, password });
  }
};

function requireCreatedAccountClientId(this: ApiWorld): string {
  if (this.createdAccountClientId === undefined) {
    throw new Error('У созданной учётки нет клиента');
  }

  return this.createdAccountClientId;
}

function createdAccountSessionPath(this: ApiWorld): string {
  if (this.createdAccountSessionId === undefined) {
    throw new Error('У клиента созданной учётки нет тренировки');
  }

  return `/api/clients/${requireCreatedAccountClientId.call(this)}/workout-sessions/${this.createdAccountSessionId}`;
}

/** JSON-объект с одним строковым полем, длина которого в байтах — ровно `sizeKb` КБ. */
function jsonBodyOfSize(sizeKb: number): string {
  const wrapper = JSON.stringify({ name: '' });
  return JSON.stringify({ name: 'x'.repeat(sizeKb * BYTES_IN_KB - wrapper.length) });
}

function expectSessionSetCookie(this: ApiWorld, clearing: boolean): ReadonlyMap<string, string> {
  const setCookie = this.sessionSetCookie;
  if (setCookie === undefined) {
    throw new Error('Ответ не содержит Set-Cookie cookie сессии');
  }

  expect(isClearingSetCookie(setCookie), setCookie).toBe(clearing);
  return parseSetCookieAttributes(setCookie);
}

Given(
  'для запроса {string} с телом {string} подготовлены данные как {роль}',
  async function (this: ApiWorld, route: string, bodyName: string, role: TestUsername) {
    this.preparedRequest = await prepareRouteRequest(route, bodyName, roleRouteData(role));
  }
);

Given(
  'я как {роль} отправил {int} невалидных запросов {string}, и на каждый получен ответ {int}',
  async function (this: ApiWorld, role: TestUsername, times: number, route: string, status: number) {
    for (let index = 1; index <= times; index += 1) {
      const response = await sendInvalidAdminRequest(role, route);
      if (response.status !== status) {
        throw new Error(
          `Запрос ${String(index)} из ${String(times)}: статус ${String(response.status)} вместо ${String(status)}, тело ${response.text}`
        );
      }
    }
  }
);

Given('учётка сценария вошла в {сервер}', async function (this: ApiWorld, server: string) {
  let session: ScenarioServerSession;
  if (server === DEV_SERVER) {
    session = await loginScenarioTrainerToDevServer();
  } else {
    this.productionServer ??= await prepareProductionServer();
    session = await loginScenarioTrainerToProductionServer(this.productionServer);
  }

  this.createdAccountBaseUrl = session.baseUrl;
  this.createdAccountCookie = session.cookie;
});

Given('у созданной учётки есть клиент', async function (this: ApiWorld) {
  const response = await sendRawRequest({
    ...requireCreatedAccount.call(this),
    method: 'POST',
    path: '/api/clients',
    body: { name: 'Клиент контракта' }
  });
  expect(response.status, response.text).toBe(201);
  const { client } = JSON.parse(response.text) as { client: { id: string } };
  this.createdAccountClientId = client.id;
});

Given('у клиента созданной учётки идёт тренировка', async function (this: ApiWorld) {
  const response = await sendRawRequest({
    ...requireCreatedAccount.call(this),
    method: 'POST',
    path: `/api/clients/${requireCreatedAccountClientId.call(this)}/workout-sessions`,
    body: { splitTag: 'ноги' }
  });
  expect(response.status, response.text).toBe(201);
  const { workoutSession } = JSON.parse(response.text) as WorkoutSessionResponse;
  this.createdAccountSessionId = workoutSession.id;
});

Given('в БД прод-сервера сценария переименована таблица клиентов', function (this: ApiWorld) {
  if (this.productionServer === undefined) {
    throw new Error('Прод-сервер в сценарии не запускался');
  }

  // Только временная БД прод-сервера сценария: dev-БД не трогается.
  const sqlite = new Database(this.productionServer.dbPath);
  try {
    sqlite.exec('ALTER TABLE clients RENAME TO clients_renamed_by_scenario');
  } finally {
    sqlite.close();
  }
});

When('я отправляю подготовленный запрос как {роль}', async function (this: ApiWorld, role: TestUsername) {
  if (this.preparedRequest === undefined) {
    throw new Error('Запрос не подготовлен');
  }

  this.httpResponse = await sendRawRequest({
    ...this.preparedRequest,
    baseUrl: getBaseUrl(),
    cookie: await roleCookie(role)
  });
});

When('я отправляю запрос {string} без входа', async function (this: ApiWorld, route: string) {
  const { method, path } = parseRoute(route);
  this.httpResponse = await sendRawRequest({
    baseUrl: getBaseUrl(),
    method,
    path,
    body: BODY_METHODS.has(method) ? {} : undefined
  });
});

When(
  'я отправляю запрос {string} без входа с сырым телом {string}',
  async function (this: ApiWorld, route: string, rawBody: string) {
    this.httpResponse = await sendRawRequest({ baseUrl: getBaseUrl(), ...parseRoute(route), rawBody });
  }
);

When(
  'я как {роль} отправляю невалидный запрос {string}',
  async function (this: ApiWorld, role: TestUsername, route: string) {
    this.httpResponse = await sendInvalidAdminRequest(role, route);
  }
);

When('я как администратор создаю учётку валидным запросом', async function (this: ApiWorld) {
  this.httpResponse = await sendRawRequest({
    baseUrl: getBaseUrl(),
    method: 'POST',
    path: '/api/admin/trainers',
    cookie: await roleCookie('Администратор'),
    body: { email: createScenarioTrainerEmail(), password: 'secret-123' }
  });
});

When('созданная учётка отправляет запрос {string}', async function (this: ApiWorld, route: string) {
  this.httpResponse = await sendRawRequest({ ...requireCreatedAccount.call(this), ...parseRoute(route) });
});

When(
  'созданная учётка отправляет запрос {string} с телом {string}',
  async function (this: ApiWorld, route: string, bodyName: string) {
    const request = await prepareRouteRequest(route, bodyName, createdAccountRouteData);
    this.httpResponse = await sendRawRequest({ ...requireCreatedAccount.call(this), ...request });
  }
);

When(
  'созданная учётка отправляет запрос {string} с сырым телом {string}',
  async function (this: ApiWorld, route: string, rawBody: string) {
    this.httpResponse = await sendRawRequest({ ...requireCreatedAccount.call(this), ...parseRoute(route), rawBody });
  }
);

When(
  'созданная учётка отправляет запрос {string} с JSON-телом размером {int} КБ',
  async function (this: ApiWorld, route: string, sizeKb: number) {
    this.httpResponse = await sendRawRequest({
      ...requireCreatedAccount.call(this),
      ...parseRoute(route),
      rawBody: jsonBodyOfSize(sizeKb)
    });
  }
);

When(
  'созданная учётка отправляет запрос {string} с Content-Encoding {string} и телом {string}',
  async function (this: ApiWorld, route: string, contentEncoding: string, rawBody: string) {
    this.httpResponse = await sendRawRequest({
      ...requireCreatedAccount.call(this),
      ...parseRoute(route),
      headers: { 'Content-Encoding': contentEncoding },
      rawBody
    });
  }
);

When(
  'созданная учётка завершает эту тренировку с сырым телом {string}',
  async function (this: ApiWorld, rawBody: string) {
    this.httpResponse = await sendRawRequest({
      ...requireCreatedAccount.call(this),
      method: 'POST',
      path: `${createdAccountSessionPath.call(this)}/complete`,
      rawBody
    });
  }
);

When('созданная учётка запрашивает эту тренировку', async function (this: ApiWorld) {
  this.createdAccountSessionResponse = await sendRawRequest({
    ...requireCreatedAccount.call(this),
    method: 'GET',
    path: createdAccountSessionPath.call(this)
  });
});

When(
  'созданная учётка переименовывает клиента в {string} запросом PATCH с Content-Type {string}',
  async function (this: ApiWorld, name: string, contentType: string) {
    if (this.createdAccountClientId === undefined) {
      throw new Error('У созданной учётки нет клиента');
    }

    this.httpResponse = await sendRawRequest({
      ...requireCreatedAccount.call(this),
      method: 'PATCH',
      path: `/api/clients/${this.createdAccountClientId}`,
      body: { name },
      contentType
    });
  }
);

When(
  'на сервер созданной учётки отправляется запрос {string} без входа',
  async function (this: ApiWorld, route: string) {
    const { baseUrl } = requireCreatedAccount.call(this);
    this.httpResponse = await sendRawRequest({ baseUrl, ...parseRoute(route) });
  }
);

Then('ответ имеет статус {int}', function (this: ApiWorld, status: number) {
  const response = requireHttpResponse.call(this);
  expect(response.status, response.text).toBe(status);
});

Then('тело ответа — JSON', function (this: ApiWorld) {
  const response = requireHttpResponse.call(this);
  expect(response.headers.get('content-type')).toBe(JSON_CONTENT_TYPE);
  expect(() => JSON.parse(response.text) as unknown, response.text).not.toThrow();
});

Then('тело ответа — пустое', function (this: ApiWorld) {
  expect(requireHttpResponse.call(this).text).toBe('');
});

Then('тело ответа ровно {string}', function (this: ApiWorld, text: string) {
  expect(requireHttpResponse.call(this).text).toBe(text);
});

Then('тело ответа не содержит {string}', function (this: ApiWorld, text: string) {
  expect(requireHttpResponse.call(this).text).not.toContain(text);
});

Then('тренировка не завершена', function (this: ApiWorld) {
  const response = this.createdAccountSessionResponse;
  if (response === undefined) {
    throw new Error('Тренировку в сценарии не запрашивали');
  }

  expect(response.status, response.text).toBe(200);
  const { workoutSession } = JSON.parse(response.text) as WorkoutSessionResponse;
  expect(workoutSession.status).toBe('in_progress');
});

Then('в выводе прод-сервера есть {string} и после него строки стека', function (this: ApiWorld, text: string) {
  const output = this.productionServer?.output ?? [];
  const index = output.findIndex(line => line.includes(text));
  expect(index, output.join('\n')).toBeGreaterThanOrEqual(0);
  expect(
    output.slice(index + 1).some(line => STACK_LINE.test(line)),
    output.join('\n')
  ).toBe(true);
});

Then('в JSON ответа поле ok равно false', function (this: ApiWorld) {
  expect(parseJsonBody.call(this)).toMatchObject({ ok: false });
});

Then('в ответе клиент с именем {string}', function (this: ApiWorld, name: string) {
  expect(parseJsonBody.call(this)).toMatchObject({ client: { name } });
});

Then('в ответе нет заголовка X-Powered-By', function (this: ApiWorld) {
  expect(requireHttpResponse.call(this).headers.get('x-powered-by')).toBeNull();
});

Then(
  String.raw`заголовок Set-Cookie cookie сессии содержит HttpOnly, SameSite=Lax, Path=\/ и Max-Age на 30 дней`,
  function (this: ApiWorld) {
    const attributes = expectSessionSetCookie.call(this, false);
    expect({
      httponly: attributes.get('httponly'),
      samesite: attributes.get('samesite')?.toLowerCase(),
      path: attributes.get('path'),
      'max-age': attributes.get('max-age')
    }).toEqual({ httponly: '', samesite: 'lax', path: '/', 'max-age': SESSION_MAX_AGE_SECONDS });
  }
);

Then(
  String.raw`заголовок Set-Cookie, снимающий cookie сессии, содержит HttpOnly, SameSite=Lax и Path=\/`,
  function (this: ApiWorld) {
    const attributes = expectSessionSetCookie.call(this, true);
    expect({
      httponly: attributes.get('httponly'),
      samesite: attributes.get('samesite')?.toLowerCase(),
      path: attributes.get('path')
    }).toEqual({ httponly: '', samesite: 'lax', path: '/' });
  }
);
