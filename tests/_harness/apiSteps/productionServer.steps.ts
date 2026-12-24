import { isIP } from 'node:net';
import { stripVTControlCharacters } from 'node:util';
import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { requireScenarioTrainer } from '../commands/admin/scenarioTrainer';
import { defaultScenarioAddressHeaders, scenarioAddress } from '../commands/auth/scenarioAddresses';
import { deleteProductionExercise, listProductionExercises } from '../commands/productionServer/productionExercises';
import {
  createProductionScenarioTrainer,
  expectProductionServerListening,
  findNonLoopbackIpv4,
  findProductionJournalRecord,
  LISTENING_LINE_PREFIX,
  occupyProductionPort,
  prepareProductionServer,
  probeProductionServer,
  productionDatabaseExists,
  type ProductionServer,
  productionServerUrl,
  productionStartupOutput,
  restartProductionServer,
  runProductionScenarioTrainerCreate,
  startDevServer,
  startProductionServer
} from '../commands/productionServer/productionServer';
import { isClearingSetCookie, rawLogin, rawLogout } from '../commands/productionServer/rawAuth';
import { getBaseUrl } from '../config/env';
import { parseSetCookieAttributes } from '../utils/setCookie';
import type { ApiWorld } from '../world.api';

const LOOPBACK = '127.0.0.1';
const STACK_LINE_PREFIX = '    at ';
const NEST_LOGGER_MARK = '[Nest]';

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
  expectProductionServerListening(server, await startProductionServer(server, vars));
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
  this.rawLoginResponse = response;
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

/** Сообщение точки входа о некорректной переменной окружения со значением. */
function invalidVariableMessage(variable: string, value: string): string {
  return `Некорректная переменная окружения ${variable}: ${JSON.stringify(value)}`;
}

function expectExitCode(this: ApiWorld, code: number): void {
  const { start, output } = requireProductionServer.call(this);
  expect(start, output.join('\n')).toEqual({ status: 'exited', code });
}

function expectOutputContains(this: ApiWorld, text: string): void {
  const { output } = requireProductionServer.call(this);
  expect(output.join('\n')).toContain(text);
}

function expectNoStack(this: ApiWorld): void {
  const { output } = requireProductionServer.call(this);
  const stackLines = output
    .map(line => stripVTControlCharacters(line))
    .filter(line => line.startsWith(STACK_LINE_PREFIX) || line.includes(NEST_LOGGER_MARK));
  expect(stackLines, output.join('\n')).toEqual([]);
}

function expectNoDatabaseFile(this: ApiWorld): void {
  const server = requireProductionServer.call(this);
  expect(productionDatabaseExists(server), server.output.join('\n')).toBe(false);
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
    await createProductionScenarioTrainer(await ensureProductionServer.call(this), password);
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
  await loginRaw.call(this, getBaseUrl(), password, defaultScenarioAddressHeaders());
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
  expectProductionServerListening(server, await restartProductionServer(server));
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

When('запускается dev-сервер с переменной окружения {string}', async function (this: ApiWorld, assignment: string) {
  await startDevServer(await ensureProductionServer.call(this), parseVariable(assignment));
});

When(
  'пользователь создаёт учётку сценария с паролем {string} командой admin:create в БД прод-сервера с переменной окружения {string}',
  async function (this: ApiWorld, password: string, assignment: string) {
    const server = await ensureProductionServer.call(this);
    this.adminCommand = await runProductionScenarioTrainerCreate(server, password, parseVariable(assignment));
  }
);

When('созданная учётка входит в прод-сервер с паролем {string}', async function (this: ApiWorld, password: string) {
  await loginRaw.call(this, productionServerUrl(requireProductionServer.call(this)), password);
});

When('созданная учётка входит в dev-сервер с паролем {string}', async function (this: ApiWorld, password: string) {
  await loginRaw.call(this, getBaseUrl(), password, defaultScenarioAddressHeaders());
});

When('созданная учётка выходит из прод-сервера', async function (this: ApiWorld) {
  await logoutRaw.call(this, productionServerUrl(requireProductionServer.call(this)));
});

When('созданная учётка выходит из dev-сервера', async function (this: ApiWorld) {
  await logoutRaw.call(this, getBaseUrl(), defaultScenarioAddressHeaders());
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
  expect(parseSetCookieAttributes(requireSessionSetCookie.call(this)).has('secure')).toBe(true);
});

Then('заголовок Set-Cookie cookie сессии не содержит Secure', function (this: ApiWorld) {
  expect(parseSetCookieAttributes(requireSessionSetCookie.call(this)).has('secure')).toBe(false);
});

Then('заголовок Set-Cookie, снимающий cookie сессии, содержит Secure', function (this: ApiWorld) {
  expect(parseSetCookieAttributes(requireClearingSetCookie.call(this)).has('secure')).toBe(true);
});

Then('заголовок Set-Cookie, снимающий cookie сессии, не содержит Secure', function (this: ApiWorld) {
  expect(parseSetCookieAttributes(requireClearingSetCookie.call(this)).has('secure')).toBe(false);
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

Then('в выводе прод-сервера нет стека ошибки', function (this: ApiWorld) {
  expectNoStack.call(this);
});

Then('в выводе dev-сервера нет стека ошибки', function (this: ApiWorld) {
  expectNoStack.call(this);
});

Then(
  'прод-сервер завершается с кодом 1 и сообщением о некорректной {word} со значением {string}',
  function (this: ApiWorld, variable: string, value: string) {
    expectExitCode.call(this, 1);
    expectOutputContains.call(this, invalidVariableMessage(variable, value));
  }
);

Then(
  'в выводе dev-сервера есть сообщение о некорректной {word} со значением {string}',
  function (this: ApiWorld, variable: string, value: string) {
    expectOutputContains.call(this, invalidVariableMessage(variable, value));
  }
);

Then('процесс dev-сервера завершился с кодом {int}', function (this: ApiWorld, code: number) {
  expectExitCode.call(this, code);
});

Then('порт dev-сервера не слушается', async function (this: ApiWorld) {
  expect(await probeProductionServer(requireProductionServer.call(this), LOOPBACK)).toEqual({ kind: 'refused' });
});

Then('файл БД прод-сервера не создан', function (this: ApiWorld) {
  expectNoDatabaseFile.call(this);
});

Then('файл БД dev-сервера не создан', function (this: ApiWorld) {
  expectNoDatabaseFile.call(this);
});

Then('заголовок Set-Cookie cookie сессии содержит Max-Age={int}', function (this: ApiWorld, seconds: number) {
  expect(parseSetCookieAttributes(requireSessionSetCookie.call(this)).get('max-age')).toBe(String(seconds));
});

Then('вход созданной учётки в прод-сервер успешен', function (this: ApiWorld) {
  const response = this.rawLoginResponse;
  if (response === undefined) {
    throw new Error('Учётка сценария не входила сырым запросом');
  }

  expect(response.status, response.text).toBe(200);
  expect(JSON.parse(response.text), response.text).toMatchObject({ ok: true });
  requireSessionSetCookie.call(this);
});

Then('команда создания учётки завершилась с кодом {int}', function (this: ApiWorld, code: number) {
  const command = this.adminCommand;
  if (command === undefined) {
    throw new Error('Команда создания учётки в сценарии не запускалась');
  }

  expect(command.code, command.output.join('\n')).toBe(code);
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
