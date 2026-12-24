import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

import { createScenarioTrainerEmail, rememberScenarioTrainer } from '../admin/scenarioTrainer';
import {
  type AuthJournalFields,
  type AuthJournalRecord,
  findLastAuthJournalRecord,
  parseAuthJournalLine
} from '../auth/authJournal';
import { sourceProcessArgs } from '../sourceProcess/sourceProcess';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
/** Префикс временных каталогов блока: по нему видно, что каталоги удалены. */
export const PRODUCTION_SERVER_DIR_PREFIX = 'gymmaster-prod-server-';
export const PRODUCTION_SERVER_ENTRY = 'src/server/index.ts';
/** Dev-сервер по исходникам без наблюдателя `node --watch`: процесс завершается сам, и виден его код выхода. */
const DEV_SERVER_ENTRY = 'src/server/dev.ts';
const ADMIN_CLI_ENTRY = 'src/server/trainers/adminCli.ts';
export const LISTENING_LINE_PREFIX = 'GymMaster http://';
const DEV_LISTENING_LINE_PREFIX = 'dev http://';
const START_TIMEOUT_MS = 20_000;
const STOP_TIMEOUT_MS = 5000;
/** Переменные окружения, которые задаёт только сценарий; `NODE_OPTIONS` — загрузчик TypeScript потомку подключает `sourceProcessArgs`. */
const STRIPPED_ENV = new Set(['NODE_ENV', 'PORT', 'NODE_OPTIONS', 'SESSION_TTL_DAYS']);
const STRIPPED_ENV_PREFIX = 'GYMMASTER_';

export type ProductionServerStart =
  | { readonly status: 'listening' }
  | { readonly status: 'exited'; readonly code: number };

/** Прод-точка входа сценария: своя БД во временном каталоге, свой порт, вывод процесса. */
export type ProductionServer = {
  readonly dir: string;
  readonly dbPath: string;
  readonly port: number;
  /** Строки stdout и stderr сервера в порядке поступления. */
  readonly output: string[];
  process?: ChildProcess;
  start?: ProductionServerStart;
  /** Свой сервер на `127.0.0.1:port`, занимающий порт. */
  portBlocker?: net.Server;
};

async function findFreePort(): Promise<number> {
  const server = net.createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, () => {
      resolve();
    });
  });
  const address = server.address();
  await new Promise<void>(resolve => {
    server.close(() => {
      resolve();
    });
  });
  if (address === null || typeof address === 'string') {
    throw new Error('Не удалось получить свободный порт');
  }

  return address.port;
}

export async function prepareProductionServer(): Promise<ProductionServer> {
  const dir = await mkdtemp(path.join(os.tmpdir(), PRODUCTION_SERVER_DIR_PREFIX));
  return { dir, dbPath: path.join(dir, 'gymmaster.db'), port: await findFreePort(), output: [] };
}

/**
 * Окружение потомка: без `NODE_ENV`, `PORT`, `SESSION_TTL_DAYS` и `GYMMASTER_*` родителя, со своими БД и портом
 * и переменными сценария.
 */
function childEnv(
  server: ProductionServer,
  vars: Readonly<Record<string, string>>
): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (!STRIPPED_ENV.has(name) && !name.startsWith(STRIPPED_ENV_PREFIX)) {
      env[name] = value;
    }
  }

  return { ...env, GYMMASTER_DB_PATH: server.dbPath, PORT: String(server.port), ...vars };
}

function collectLines(child: ChildProcess, output: string[]): void {
  for (const stream of [child.stdout, child.stderr]) {
    if (stream !== null) {
      createInterface({ input: stream }).on('line', line => {
        output.push(line);
      });
    }
  }
}

function waitForClose(child: ChildProcess): Promise<number> {
  return new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve(child.exitCode ?? 1);
      return;
    }
    child.once('close', code => {
      resolve(code ?? 1);
    });
  });
}

/** Итог команды: код выхода и строки stdout и stderr. */
export type CommandResult = {
  readonly code: number;
  readonly output: readonly string[];
};

/** Команда создания учётки с ролью platform_admin в БД сервера — CLI по исходникам с переменными сценария. */
async function runAdminCreate(
  server: ProductionServer,
  email: string,
  password: string,
  vars: Readonly<Record<string, string>>
): Promise<CommandResult> {
  const child = spawn(process.execPath, sourceProcessArgs(ADMIN_CLI_ENTRY, ['create', email]), {
    cwd: ROOT,
    env: childEnv(server, vars),
    stdio: ['pipe', 'pipe', 'pipe']
  });
  const output: string[] = [];
  collectLines(child, output);
  child.stdin.end(`${password}\n`);

  return { code: await waitForClose(child), output };
}

/** Учётка с ролью platform_admin в БД сервера — через CLI по исходникам, до старта сервера. */
export async function createProductionAccount(
  server: ProductionServer,
  email: string,
  password: string
): Promise<void> {
  const { code, output } = await runAdminCreate(server, email, password, {});
  if (code !== 0) {
    throw new Error(`Учётка ${email} не создана (код ${String(code)}):\n${output.join('\n')}`);
  }
}

/** Учётка сценария в БД сервера: её запоминает `rememberScenarioTrainer`, удаляет общий `After`. */
export async function createProductionScenarioTrainer(server: ProductionServer, password: string): Promise<void> {
  const email = createScenarioTrainerEmail();
  await createProductionAccount(server, email, password);
  rememberScenarioTrainer({ email, password });
}

/** Создание учётки сценария командой с переменными сценария; код выхода не проверяется, а возвращается. */
export async function runProductionScenarioTrainerCreate(
  server: ProductionServer,
  password: string,
  vars: Readonly<Record<string, string>>
): Promise<CommandResult> {
  const email = createScenarioTrainerEmail();
  rememberScenarioTrainer({ email, password });
  return await runAdminCreate(server, email, password, vars);
}

/** Файл БД сервера существует. */
export function productionDatabaseExists(server: ProductionServer): boolean {
  return existsSync(server.dbPath);
}

/** Занимает порт сервера на `127.0.0.1` своим `net.Server`. */
export async function occupyProductionPort(server: ProductionServer): Promise<void> {
  const blocker = net.createServer();
  await new Promise<void>((resolve, reject) => {
    blocker.once('error', reject);
    blocker.listen(server.port, '127.0.0.1', () => {
      resolve();
    });
  });
  server.portBlocker = blocker;
}

function waitForStart(
  server: ProductionServer,
  child: ChildProcess,
  listeningLinePrefix: string
): Promise<ProductionServerStart> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      clearInterval(poll);
      reject(new Error(`Сервер не стартовал за ${String(START_TIMEOUT_MS)} мс:\n${server.output.join('\n')}`));
    }, START_TIMEOUT_MS);
    const poll = setInterval(() => {
      if (server.output.some(line => line.startsWith(listeningLinePrefix))) {
        clearInterval(poll);
        clearTimeout(timer);
        resolve({ status: 'listening' });
      }
    }, 50);

    void waitForClose(child).then(code => {
      clearInterval(poll);
      clearTimeout(timer);
      resolve({ status: 'exited', code });
    });
  });
}

/**
 * Запускает точку входа сервера по исходникам и ждёт строки о прослушивании или выхода процесса. Процесс, который
 * не завершился сам, останавливает `stopProductionServer` в `After`.
 */
async function startSourceServer(
  server: ProductionServer,
  entry: string,
  listeningLinePrefix: string,
  vars: Readonly<Record<string, string>>
): Promise<ProductionServerStart> {
  if (server.process !== undefined) {
    throw new Error('Сервер сценария уже запущен');
  }

  const child = spawn(process.execPath, sourceProcessArgs(entry), {
    cwd: ROOT,
    env: childEnv(server, vars),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  server.process = child;
  collectLines(child, server.output);

  const start = await waitForStart(server, child, listeningLinePrefix);
  server.start = start;
  return start;
}

/** Запускает `src/server/index.ts` по исходникам и ждёт строки о прослушивании или выхода процесса. */
export async function startProductionServer(
  server: ProductionServer,
  vars: Readonly<Record<string, string>> = {}
): Promise<ProductionServerStart> {
  return await startSourceServer(server, PRODUCTION_SERVER_ENTRY, LISTENING_LINE_PREFIX, vars);
}

/** Запускает `src/server/dev.ts` по исходникам на БД и порту сценария и ждёт строки о прослушивании или выхода. */
export async function startDevServer(
  server: ProductionServer,
  vars: Readonly<Record<string, string>>
): Promise<ProductionServerStart> {
  return await startSourceServer(server, DEV_SERVER_ENTRY, DEV_LISTENING_LINE_PREFIX, vars);
}

/** Требует, чтобы сервер начал слушать порт; иначе ошибка с выводом процесса. */
export function expectProductionServerListening(server: ProductionServer, start: ProductionServerStart): void {
  if (start.status !== 'listening') {
    throw new Error(`Прод-сервер завершился с кодом ${String(start.code)}:\n${server.output.join('\n')}`);
  }
}

export function productionServerUrl(server: ProductionServer, host = '127.0.0.1'): string {
  return `http://${host}:${String(server.port)}`;
}

/** Строки вывода до строки о прослушивании включительно. */
export function productionStartupOutput(server: ProductionServer): readonly string[] {
  const index = server.output.findIndex(line => line.startsWith(LISTENING_LINE_PREFIX));
  return index === -1 ? server.output : server.output.slice(0, index + 1);
}

/** Последняя запись журнала входов в выводе сервера с полями `fields`. */
export function findProductionJournalRecord(server: ProductionServer, fields: AuthJournalFields): AuthJournalRecord {
  const records = server.output.map(line => parseAuthJournalLine(line)).filter(record => record !== undefined);
  const record = findLastAuthJournalRecord(records, fields);
  if (record === undefined) {
    throw new Error(`В выводе прод-сервера нет записи ${JSON.stringify(fields)}:\n${server.output.join('\n')}`);
  }

  return record;
}

export type AddressProbe = { readonly kind: 'response'; readonly status: number } | { readonly kind: 'refused' };

function isConnectionRefused(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof Error && 'code' in cause && cause.code === 'ECONNREFUSED';
}

/** Запрос `GET /api/current-user` к порту сервера по адресу `host`: ответ или отказ в соединении. */
export async function probeProductionServer(server: ProductionServer, host: string): Promise<AddressProbe> {
  try {
    const response = await fetch(`${productionServerUrl(server, host)}/api/current-user`, { redirect: 'manual' });
    await response.arrayBuffer();
    return { kind: 'response', status: response.status };
  } catch (error) {
    if (isConnectionRefused(error)) {
      return { kind: 'refused' };
    }
    throw error;
  }
}

/** Первый не-loopback IPv4-адрес машины. */
export function findNonLoopbackIpv4(): string {
  const address = Object.values(os.networkInterfaces())
    .flatMap(addresses => addresses ?? [])
    .find(info => info.family === 'IPv4' && !info.internal);
  if (address === undefined) {
    throw new Error('На машине тестов нет не-loopback IPv4-интерфейса: сценарий проверить нельзя');
  }

  return address.address;
}

async function stopProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  const closed = waitForClose(child);
  child.kill('SIGTERM');
  const stopped = await Promise.race([
    closed.then(() => true),
    new Promise<boolean>(resolve => {
      setTimeout(() => {
        resolve(false);
      }, STOP_TIMEOUT_MS).unref();
    })
  ]);
  if (!stopped) {
    child.kill('SIGKILL');
    await closed;
  }
}

/** Перезапускает сервер на той же БД; вывод прежнего процесса забывается: по нему ждут строку о прослушивании. */
export async function restartProductionServer(
  server: ProductionServer,
  vars: Readonly<Record<string, string>> = {}
): Promise<ProductionServerStart> {
  if (server.process === undefined) {
    throw new Error('Прод-сервер сценария не запущен');
  }

  await stopProcess(server.process);
  server.output.length = 0;
  server.process = undefined;
  server.start = undefined;
  return await startProductionServer(server, vars);
}

/** Завершает процесс сервера, освобождает занятый порт и удаляет временный каталог. */
export async function stopProductionServer(server: ProductionServer): Promise<void> {
  try {
    if (server.process !== undefined) {
      await stopProcess(server.process);
    }
    const blocker = server.portBlocker;
    if (blocker !== undefined) {
      await new Promise<void>(resolve => {
        blocker.close(() => {
          resolve();
        });
      });
    }
  } finally {
    await rm(server.dir, { recursive: true, force: true });
  }
}
