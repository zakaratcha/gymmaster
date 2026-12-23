import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
/** Загрузчик TypeScript, общий с npm-скриптами; абсолютный URL не зависит от cwd потомка. */
const REGISTER_TS_URL = pathToFileURL(path.join(ROOT, 'scripts/register-ts.mjs')).href;
const ENTRY = 'src/server/trainers/adminCli.ts';
/** Каждый вызов компилирует исходники загрузчиком. */
const CASE_TIMEOUT_MS = 30_000;

const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-admin-cli-'));
const dbPath = path.join(dbDir, 'test.db');

type CliResult = {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
};

/** Окружение без `NODE_OPTIONS`: загрузчик подключает `--import`, второй раз он компилировал бы каждый файл заново. */
function cliEnv(): Record<string, string | undefined> {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== 'NODE_OPTIONS'));
  return { ...env, GYMMASTER_DB_PATH: dbPath };
}

/** stdin открыт и пуст до конца процесса: чтение пароля ждало бы ввода, и процесс убивался бы по таймауту. */
const OPEN_EMPTY_STDIN = Symbol('open empty stdin');
/** Процесс, который ждёт ввода, убивается раньше таймаута случая: код `null` виден в сравнении. */
const PROCESS_TIMEOUT_MS = CASE_TIMEOUT_MS - 5000;

/** Запускает команду дочерним процессом; stdin получает `input` и сразу закрывается, кроме `OPEN_EMPTY_STDIN`. */
async function runCli(args: readonly string[], input: string | typeof OPEN_EMPTY_STDIN = ''): Promise<CliResult> {
  const child = spawn(process.execPath, ['--import', REGISTER_TS_URL, ENTRY, ...args], {
    cwd: ROOT,
    env: cliEnv(),
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: PROCESS_TIMEOUT_MS
  });

  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk: string) => {
    stdout += chunk;
  });
  child.stderr.on('data', (chunk: string) => {
    stderr += chunk;
  });
  if (input !== OPEN_EMPTY_STDIN) {
    child.stdin.end(input);
  }

  const code = await new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });

  return { code, stdout, stderr };
}

afterAll(() => {
  rmSync(dbDir, { recursive: true, force: true });
});

describe('adminCli', () => {
  it(
    'без аргументов печатает использование в stderr и выходит с кодом 1',
    async () => {
      expect(await runCli([])).toEqual({
        code: 1,
        stdout: '',
        stderr: 'Использование: npm run [prod:]admin:create|admin:grant|admin:revoke -- <email>\n'
      });
    },
    CASE_TIMEOUT_MS
  );

  it(
    'отклоняет некорректный email, не создавая файл БД',
    async () => {
      expect(await runCli(['create', 'bad'])).toEqual({ code: 1, stdout: '', stderr: 'Некорректный email: bad\n' });
      expect(existsSync(dbPath)).toBe(false);
    },
    CASE_TIMEOUT_MS
  );

  it(
    'создаёт администратора с паролем из stdin и нормализованным email',
    async () => {
      expect(await runCli(['create', 'Owner@Example.com'], 'secret-123\n')).toEqual({
        code: 0,
        stdout: 'Создан администратор owner@example.com\n',
        stderr: ''
      });
    },
    CASE_TIMEOUT_MS
  );

  it(
    'отклоняет занятый email до чтения пароля',
    async () => {
      expect(await runCli(['create', 'owner@example.com'], OPEN_EMPTY_STDIN)).toEqual({
        code: 1,
        stdout: '',
        stderr: 'Учётка с таким email уже существует\n'
      });
    },
    CASE_TIMEOUT_MS
  );

  it(
    'отклоняет короткий пароль',
    async () => {
      expect(await runCli(['create', 'x@example.com'], 'short\n')).toEqual({
        code: 1,
        stdout: '',
        stderr: 'Пароль должен быть не короче 8 символов\n'
      });
    },
    CASE_TIMEOUT_MS
  );

  it(
    'снимает роль у учётки с ролью',
    async () => {
      expect(await runCli(['revoke', 'owner@example.com'])).toEqual({
        code: 0,
        stdout: 'Роль platform_admin снята у owner@example.com\n',
        stderr: ''
      });
    },
    CASE_TIMEOUT_MS
  );

  it(
    'при повторном снятии сообщает, что роли нет',
    async () => {
      expect(await runCli(['revoke', 'owner@example.com'])).toEqual({
        code: 0,
        stdout: 'У учётки owner@example.com нет роли platform_admin\n',
        stderr: ''
      });
    },
    CASE_TIMEOUT_MS
  );

  it(
    'выдаёт роль учётке без роли',
    async () => {
      expect(await runCli(['grant', 'owner@example.com'])).toEqual({
        code: 0,
        stdout: 'Роль platform_admin выдана owner@example.com\n',
        stderr: ''
      });
    },
    CASE_TIMEOUT_MS
  );

  it(
    'при повторной выдаче сообщает, что роль уже выдана',
    async () => {
      expect(await runCli(['grant', 'owner@example.com'])).toEqual({
        code: 0,
        stdout: 'Роль platform_admin уже выдана owner@example.com\n',
        stderr: ''
      });
    },
    CASE_TIMEOUT_MS
  );

  it(
    'отклоняет неизвестную учётку',
    async () => {
      expect(await runCli(['grant', 'ghost@example.com'])).toEqual({
        code: 1,
        stdout: '',
        stderr: 'Учётка ghost@example.com не найдена\n'
      });
    },
    CASE_TIMEOUT_MS
  );
});
