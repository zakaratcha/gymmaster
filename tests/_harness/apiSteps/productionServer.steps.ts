import { isIP } from 'node:net';
import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import {
  createScenarioTrainerEmail,
  rememberScenarioTrainer,
  requireScenarioTrainer
} from '../commands/admin/scenarioTrainer';
import { DEFAULT_ADDRESS_ALIAS, scenarioAddress } from '../commands/auth/scenarioAddresses';
import { deleteProductionExercise, listProductionExercises } from '../commands/productionServer/productionExercises';
import {
  createProductionAccount,
  findNonLoopbackIpv4,
  findProductionJournalRecord,
  LISTENING_LINE_PREFIX,
  occupyProductionPort,
  prepareProductionServer,
  probeProductionServer,
  type ProductionServer,
  type ProductionServerStart,
  productionServerUrl,
  productionStartupOutput,
  restartProductionServer,
  startProductionServer
} from '../commands/productionServer/productionServer';
import { isClearingSetCookie, rawLogin, rawLogout, setCookieAttributes } from '../commands/productionServer/rawAuth';
import { getBaseUrl } from '../config/env';
import type { ApiWorld } from '../world.api';

const LOOPBACK = '127.0.0.1';

async function ensureProductionServer(this: ApiWorld): Promise<ProductionServer> {
  this.productionServer ??= await prepareProductionServer();
  return this.productionServer;
}

function requireProductionServer(this: ApiWorld): ProductionServer {
  if (this.productionServer === undefined) {
    throw new Error('Прод-сервер в сценарии не запускался');
  }

  return this.productionServer;
}

/** Переменная окружения `ИМЯ=значение`. */
function parseVariable(assignment: string): Readonly<Record<string, string>> {
  const index = assignment.indexOf('=');
  if (index < 1) {
    throw new Error(`Ожидалась переменная вида ИМЯ=значение: ${assignment}`);
  }

  return { [assignment.slice(0, index)]: assignment.slice(index + 1) };
}

async function startListening(this: ApiWorld, vars: Readonly<Record<string, string>>): Promise<void> {
  const server = await ensureProductionServer.call(this);
  expectListening(server, await startProductionServer(server, vars));
}

function expectListening(server: ProductionServer, start: ProductionServerStart): void {
  if (start.status !== 'listening') {
    throw new Error(`Прод-сервер завершился с кодом ${String(start.code)}:\n${server.output.join('\n')}`);
  }
}

async function launch(this: ApiWorld, vars: Readonly<Record<string, string>>): Promise<void> {
  await startProductionServer(await ensureProductionServer.call(this), vars);
}

function requireSessionSetCookie(this: ApiWorld): string {
  if (this.sessionSetCookie === undefined) {
    throw new Error('Ответ не содержит Set-Cookie cookie сессии');
  }

  return this.sessionSetCookie;
}

function requireClearingSetCookie(this: ApiWorld): string {
  const setCookie = requireSessionSetCookie.call(this);
  if (!isClearingSetCookie(setCookie)) {
    throw new Error(`Set-Cookie не снимает cookie сессии: ${setCookie}`);
  }

  return setCookie;
}

async function loginRaw(
  this: ApiWorld,
  baseUrl: string,
  password: string,
  headers?: Record<string, string>
): Promise<void> {
  const { email } = requireScenarioTrainer();
  const response = await rawLogin(baseUrl, { email, password }, headers);
  this.sessionSetCookie = response.sessionSetCookie;
  this.loginSetCookie = response.sessionSetCookie;
}

function requireLoginSetCookie(this: ApiWorld): string {
  if (this.loginSetCookie === undefined) {
    throw new Error('Учётка сценария не входила сырым запросом');
  }

  return this.loginSetCookie;
}

async function logoutRaw(this: ApiWorld, baseUrl: string, headers?: Record<string, string>): Promise<void> {
  const response = await rawLogout(baseUrl, requireLoginSetCookie.call(this), headers);
  expect(response.status).toBe(204);
  this.sessionSetCookie = response.sessionSetCookie;
}

/** Адрес сценария для запросов к dev-серверу: он доверяет `X-Forwarded-For` от loopback. */
function devHeaders(): Record<string, string> {
  return { 'X-Forwarded-For': scenarioAddress(DEFAULT_ADDRESS_ALIAS) };
}

function expectExitedWithError(this: ApiWorld, text: string): void {
  const { start, output } = requireProductionServer.call(this);
  const log = output.join('\n');
  expect(start?.status, log).toBe('exited');
  expect(start?.status === 'exited' ? start.code : 0, log).not.toBe(0);
  expect(log).toContain(text);
}

Given(
  'в БД прод-сервера создана учётка сценария с паролем {string}',
  async function (this: ApiWorld, password: string) {
    const email = createScenarioTrainerEmail();
    await createProductionAccount(await ensureProductionServer.call(this), email, password);
    rememberScenarioTrainer({ email, password });
  }
);

Given('прод-сервер запущен без настройки окружения', async function (this: ApiWorld) {
  await startListening.call(this, {});
});

Given('прод-сервер запущен с переменной окружения {string}', async function (this: ApiWorld, assignment: string) {
  await startListening.call(this, parseVariable(assignment));
});

Given('порт прод-сервера на 127.0.0.1 занят другим процессом', async function (this: ApiWorld) {
  await occupyProductionPort(await ensureProductionServer.call(this));
});

Given('созданная учётка вошла в прод-сервер с паролем {string}', async function (this: ApiWorld, password: string) {
  await loginRaw.call(this, productionServerUrl(requireProductionServer.call(this)), password);
  requireSessionSetCookie.call(this);
});

Given('созданная учётка вошла в dev-сервер с паролем {string}', async function (this: ApiWorld, password: string) {
  await loginRaw.call(this, getBaseUrl(), password, devHeaders());
  requireSessionSetCookie.call(this);
});

Given('созданная учётка удалила на прод-сервере все упражнения стартового набора', async function (this: ApiWorld) {
  const server = requireProductionServer.call(this);
  const cookie = requireLoginSetCookie.call(this);
  const exercises = await listProductionExercises(server, cookie);
  // Пустой список до удаления прошёл бы сценарий вхолостую.
  expect(exercises.length).toBeGreaterThan(0);
  for (const { id } of exercises) {
    expect(await deleteProductionExercise(server, cookie, id)).toEqual({ result: 'deleted' });
  }
  expect(await listProductionExercises(server, cookie)).toEqual([]);
});

When('прод-сервер перезапускается без настройки окружения', async function (this: ApiWorld) {
  const server = requireProductionServer.call(this);
  expectListening(server, await restartProductionServer(server));
});

When('созданная учётка запрашивает на прод-сервере список упражнений с архивными', async function (this: ApiWorld) {
  this.exercises = await listProductionExercises(requireProductionServer.call(this), requireLoginSetCookie.call(this));
});

When('запускается прод-сервер без настройки окружения', async function (this: ApiWorld) {
  await launch.call(this, {});
});

When('запускается прод-сервер с переменной окружения {string}', async function (this: ApiWorld, assignment: string) {
  await launch.call(this, parseVariable(assignment));
});

When('созданная учётка входит в прод-сервер с паролем {string}', async function (this: ApiWorld, password: string) {
  await loginRaw.call(this, productionServerUrl(requireProductionServer.call(this)), password);
});

When('созданная учётка входит в dev-сервер с паролем {string}', async function (this: ApiWorld, password: string) {
  await loginRaw.call(this, getBaseUrl(), password, devHeaders());
});

When('созданная учётка выходит из прод-сервера', async function (this: ApiWorld) {
  await logoutRaw.call(this, productionServerUrl(requireProductionServer.call(this)));
});

When('созданная учётка выходит из dev-сервера', async function (this: ApiWorld) {
  await logoutRaw.call(this, getBaseUrl(), devHeaders());
});

When(
  'с 127.0.0.1 выполняется вход в созданную учётку на прод-сервере с паролем {string} и заголовком X-Forwarded-For с адресом {word}',
  async function (this: ApiWorld, password: string, alias: string) {
    const server = requireProductionServer.call(this);
    await loginRaw.call(this, productionServerUrl(server, LOOPBACK), password, {
      'X-Forwarded-For': scenarioAddress(alias)
    });
  }
);

When(
  'пользователь обращается к порту прод-сервера по адресу сетевого интерфейса, отличному от loopback',
  async function (this: ApiWorld) {
    const probe = await probeProductionServer(requireProductionServer.call(this), findNonLoopbackIpv4());
    this.addressProbes = { ...this.addressProbes, external: probe };
  }
);

When('пользователь обращается к порту прод-сервера по 127.0.0.1', async function (this: ApiWorld) {
  const probe = await probeProductionServer(requireProductionServer.call(this), LOOPBACK);
  this.addressProbes = { ...this.addressProbes, loopback: probe };
});

Then('заголовок Set-Cookie cookie сессии содержит Secure', function (this: ApiWorld) {
  expect(setCookieAttributes(requireSessionSetCookie.call(this))).toContain('secure');
});

Then('заголовок Set-Cookie cookie сессии не содержит Secure', function (this: ApiWorld) {
  expect(setCookieAttributes(requireSessionSetCookie.call(this))).not.toContain('secure');
});

Then('заголовок Set-Cookie, снимающий cookie сессии, содержит Secure', function (this: ApiWorld) {
  expect(setCookieAttributes(requireClearingSetCookie.call(this))).toContain('secure');
});

Then('заголовок Set-Cookie, снимающий cookie сессии, не содержит Secure', function (this: ApiWorld) {
  expect(setCookieAttributes(requireClearingSetCookie.call(this))).not.toContain('secure');
});

Then('в логе прод-сервера при старте есть предупреждение об отключённом Secure', function (this: ApiWorld) {
  const startup = productionStartupOutput(requireProductionServer.call(this));
  expect(startup.some(line => line.includes('GYMMASTER_COOKIE_SECURE=false') && line.includes('Secure'))).toBe(true);
});

Then(
  'прод-сервер завершается с ненулевым кодом и сообщением о некорректной {word}',
  function (this: ApiWorld, variable: string) {
    expectExitedWithError.call(this, `Некорректная переменная окружения ${variable}`);
  }
);

Then('прод-сервер завершается с ненулевым кодом и сообщением об ошибке прослушивания', function (this: ApiWorld) {
  const server = requireProductionServer.call(this);
  expectExitedWithError.call(this, `Не удалось слушать 127.0.0.1:${String(server.port)}`);
  expect(server.output.join('\n')).toContain('EADDRINUSE');
});

Then('в логе прод-сервера нет строки о прослушивании адреса', function (this: ApiWorld) {
  const { output } = requireProductionServer.call(this);
  expect(output.filter(line => line.includes(LISTENING_LINE_PREFIX))).toEqual([]);
});

Then('прод-сервер стартует и отвечает на запросы', async function (this: ApiWorld) {
  const server = requireProductionServer.call(this);
  expect(server.start, server.output.join('\n')).toEqual({ status: 'listening' });
  expect(await probeProductionServer(server, LOOPBACK)).toEqual({ kind: 'response', status: 403 });
});

Then('соединение по адресу сетевого интерфейса отклоняется', function (this: ApiWorld) {
  expect(this.addressProbes?.external).toEqual({ kind: 'refused' });
});

Then('обращение по адресу сетевого интерфейса получает ответ прод-сервера', function (this: ApiWorld) {
  expect(this.addressProbes?.external).toEqual({ kind: 'response', status: 403 });
});

Then('обращение по 127.0.0.1 получает ответ прод-сервера', function (this: ApiWorld) {
  expect(this.addressProbes?.loopback).toEqual({ kind: 'response', status: 403 });
});

Then(
  'в логе прод-сервера есть запись о неудачном входе с email созданной учётки и адресом {word}',
  function (this: ApiWorld, address: string) {
    this.authJournalLine = findProductionJournalRecord(requireProductionServer.call(this), {
      event: 'login_failed',
      email: requireScenarioTrainer().email,
      address: isIP(address) === 0 ? scenarioAddress(address) : address
    }).line;
  }
);
