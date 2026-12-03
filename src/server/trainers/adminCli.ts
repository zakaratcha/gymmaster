import { eq } from 'drizzle-orm';

import { getDb } from '../db/client.ts';
import { migrate } from '../db/migrate.ts';
import { trainers } from '../db/schema.ts';
import { INITIAL_PASSWORD_INPUT_STATE } from './adminCli.models.ts';
import { applyPasswordInput, parseAdminCliArgs, readFirstLine } from './adminCli.utils.ts';
import { isValidEmail, normalizeEmail, validatePassword } from './trainerMapper.ts';
import { createTrainerAccount, setPlatformAdmin, TRAINER_EMAIL_CONFLICT_ERROR } from './trainersAdminService.ts';

const USAGE = 'Использование: npm run [prod:]admin:create|admin:grant|admin:revoke -- <email>';
const CANCEL_EXIT_CODE = 130;

class AdminCliError extends Error {
  readonly exitCode: number;

  constructor(message: string, exitCode = 1) {
    super(message);
    this.exitCode = exitCode;
  }
}

async function readStdinToEnd(): Promise<string> {
  process.stdin.setEncoding('utf8');
  let text = '';
  for await (const chunk of process.stdin) {
    if (typeof chunk === 'string') {
      text += chunk;
    }
  }
  return text;
}

/** Скрытый ввод одной строки в raw-режиме; `undefined` — ввод отменён. */
async function promptHidden(prompt: string): Promise<string | undefined> {
  process.stderr.write(prompt);

  return new Promise(resolve => {
    let state = INITIAL_PASSWORD_INPUT_STATE;

    const finish = (value?: string): void => {
      process.stdin.off('data', onData);
      process.stdin.off('end', onEnd);
      process.stdin.pause();
      process.stderr.write('\n');
      resolve(value);
    };

    function onData(chunk: string | Buffer): void {
      if (typeof chunk !== 'string') {
        return;
      }

      const step = applyPasswordInput(state, chunk);
      state = step.state;
      if (step.result === 'pending') {
        return;
      }

      finish(step.result === 'cancel' ? undefined : step.result.done);
    }

    function onEnd(): void {
      finish();
    }

    process.stdin.on('data', onData);
    process.stdin.on('end', onEnd);
    process.stdin.resume();
  });
}

async function readPasswordFromTerminal(): Promise<string> {
  process.stdin.setEncoding('utf8');
  process.stdin.setRawMode(true);
  try {
    const password = await promptHidden('Пароль: ');
    if (password === undefined) {
      throw new AdminCliError('', CANCEL_EXIT_CODE);
    }

    const repeated = await promptHidden('Повторите пароль: ');
    if (repeated === undefined) {
      throw new AdminCliError('', CANCEL_EXIT_CODE);
    }

    if (password !== repeated) {
      throw new AdminCliError('Пароли не совпадают');
    }

    return password;
  } finally {
    process.stdin.setRawMode(false);
  }
}

async function readPassword(): Promise<string> {
  if (process.stdin.isTTY) {
    return readPasswordFromTerminal();
  }

  return readFirstLine(await readStdinToEnd());
}

async function trainerEmailExists(email: string): Promise<boolean> {
  const rows = await getDb().select({ id: trainers.id }).from(trainers).where(eq(trainers.email, email)).limit(1);
  return rows.length > 0;
}

async function createAdmin(email: string): Promise<string> {
  if (await trainerEmailExists(email)) {
    throw new AdminCliError(TRAINER_EMAIL_CONFLICT_ERROR);
  }

  const passwordResult = validatePassword(await readPassword());
  if (!passwordResult.ok) {
    throw new AdminCliError(passwordResult.error);
  }

  const result = await createTrainerAccount({ email, password: passwordResult.value }, { platformAdmin: true });
  if (!result.ok) {
    throw new AdminCliError(result.error);
  }

  return `Создан администратор ${email}`;
}

async function changePlatformAdmin(email: string, platformAdmin: boolean): Promise<string> {
  const result = await setPlatformAdmin(email, platformAdmin);
  if (!result.ok) {
    throw new AdminCliError(`Учётка ${email} не найдена`);
  }

  if (!result.changed) {
    return platformAdmin ? `Роль platform_admin уже выдана ${email}` : `У учётки ${email} нет роли platform_admin`;
  }

  return platformAdmin ? `Роль platform_admin выдана ${email}` : `Роль platform_admin снята у ${email}`;
}

async function run(argv: readonly string[]): Promise<string> {
  const args = parseAdminCliArgs(argv);
  if (!args.ok) {
    throw new AdminCliError(USAGE);
  }

  const email = normalizeEmail(args.email);
  if (!isValidEmail(email)) {
    throw new AdminCliError(`Некорректный email: ${args.email}`);
  }

  await migrate();

  switch (args.command) {
    case 'create': {
      return createAdmin(email);
    }
    case 'grant': {
      return changePlatformAdmin(email, true);
    }
    case 'revoke': {
      return changePlatformAdmin(email, false);
    }
  }
}

try {
  console.info(await run(process.argv.slice(2)));
} catch (error) {
  if (error instanceof AdminCliError) {
    if (error.message.length > 0) {
      console.error(error.message);
    }
    process.exit(error.exitCode);
  }

  console.error(error);
  process.exit(1);
}
