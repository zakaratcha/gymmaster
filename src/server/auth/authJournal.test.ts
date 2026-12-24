/* eslint-disable sonarjs/no-hardcoded-ip -- адреса клиентов — входные данные тестов */
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { eq } from 'drizzle-orm';
import type { Response } from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

import type { AuthContext } from './authContext.ts';

const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-auth-journal-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

const START = new Date('2026-12-03T10:00:00.000Z');
const MINUTE_MS = 60 * 1000;
const PASSWORD = 'secret-123';
const WRONG_PASSWORD = 'wrong-pass-1';
const NEW_PASSWORD = 'new-secret-1';
const SECRETS = [PASSWORD, WRONG_PASSWORD, NEW_PASSWORD];
const LOGIN_FAILED = 'Неверный логин или пароль';
const LOGIN_LIMITED = 'Слишком много попыток входа. Повторите через несколько минут';
const PASSWORD_LIMITED = 'Слишком много попыток смены пароля. Повторите через несколько минут';

type AuthService = typeof import('./authService.ts');

type Modules = {
  readonly service: AuthService;
  readonly configureRateLimits: (typeof import('./rateLimits.ts'))['configureRateLimits'];
  readonly config: (typeof import('./rateLimit.models.ts'))['PROD_RATE_LIMIT_CONFIG'];
  insertTrainer(email: string, password: string, status?: 'active' | 'blocked'): Promise<string>;
  readPasswordHash(id: string): string | undefined;
  issueSession(trainerId: string): string;
  sessionIds(trainerId: string): readonly string[];
};

async function loadModules(): Promise<Modules> {
  const { migrate } = await import('../db/migrate.ts');
  const { DatabaseService } = await import('../db/database.service.ts');
  const { getDb } = await import('../db/client.ts');
  const { sessions, trainers } = await import('../db/schema.ts');
  const service = await import('./authService.ts');
  const { configureRateLimits } = await import('./rateLimits.ts');
  const { PROD_RATE_LIMIT_CONFIG } = await import('./rateLimit.models.ts');
  const sessionStore = await import('./sessionStore.ts');

  migrate(new DatabaseService());

  const readPasswordHash = (id: string): string | undefined =>
    getDb().select().from(trainers).where(eq(trainers.id, id)).get()?.password;

  return {
    service,
    configureRateLimits,
    config: PROD_RATE_LIMIT_CONFIG,
    async insertTrainer(email, password, status = 'active') {
      const id = randomUUID();
      const now = new Date().toISOString();
      const hash = await bcrypt.hash(password, 4);
      getDb()
        .insert(trainers)
        .values({ id, email, password: hash, status, admin: 0, createdAt: now, updatedAt: now })
        .run();
      return id;
    },
    readPasswordHash,
    issueSession(trainerId) {
      const token = sessionStore.issueSession(trainerId, readPasswordHash(trainerId) ?? '');
      if (token === undefined) {
        throw new Error('Сессия не выдана');
      }
      return token;
    },
    sessionIds(trainerId) {
      return getDb()
        .select()
        .from(sessions)
        .where(eq(sessions.trainerId, trainerId))
        .all()
        .map(session => session.id);
    }
  };
}

function fakeResponse(): Response {
  return { cookie: vi.fn() } as unknown as Response;
}

/** Ответ, на котором выдача сессии бросает исключение. */
function throwingResponse(): Response {
  return {
    cookie: vi.fn(() => {
      throw new Error('cookie failed');
    })
  } as unknown as Response;
}

function journalEvents(): string[] {
  return journal().map(entry => {
    const { event, reason, limit } = entry as { event: string; reason?: string; limit?: string };
    return `${event}:${reason ?? limit ?? ''}`;
  });
}

function uniqueEmail(prefix: string): string {
  return `${prefix}-${randomUUID()}@local`;
}

let addressCounter = 0;
let modules: Modules;
let warn: MockInstance<(...args: unknown[]) => void>;
let compare: MockInstance;

function uniqueAddress(): string {
  addressCounter += 1;
  return `2001:db8:${addressCounter.toString(16)}::1`;
}

function journalLines(): string[] {
  return warn.mock.calls.map(([line]) => String(line));
}

function journal(): unknown[] {
  return journalLines().map(line => {
    expect(line.startsWith('auth-journal ')).toBe(true);
    return JSON.parse(line.slice('auth-journal '.length)) as unknown;
  });
}

function lastJournalEntry(): unknown {
  return journal().at(-1);
}

function advance(ms: number): void {
  vi.setSystemTime(Date.now() + ms);
}

async function loginTimes(email: string, password: string, times: number, address = uniqueAddress()): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    const result = await modules.service.login(email, password, address, fakeResponse());
    expect(result).toEqual({ ok: false, error: LOGIN_FAILED });
  }
}

async function createAuth(): Promise<AuthContext> {
  const email = uniqueEmail('coach');
  const trainerId = await modules.insertTrainer(email, PASSWORD);
  return { trainerId, email, status: 'active', roles: ['trainer'] };
}

async function changeTimes(auth: AuthContext, currentPassword: string, times: number): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    const result = await modules.service.changeOwnPassword(
      auth,
      { currentPassword, newPassword: NEW_PASSWORD },
      '203.0.113.9',
      fakeResponse()
    );
    expect(result).toEqual({ ok: false, status: 400, error: 'Неверный текущий пароль' });
  }
}

function changeWithCorrectPassword(auth: AuthContext, res = fakeResponse()) {
  return modules.service.changeOwnPassword(
    auth,
    { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
    '203.0.113.9',
    res
  );
}

describe('журнал и лимиты входа и смены пароля', () => {
  beforeAll(async () => {
    modules = await loadModules();
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(START);
    modules.configureRateLimits(modules.config);
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {
      // журнал не выводится в консоль тестов
    });
    compare = vi.spyOn(bcrypt, 'compare');
  });

  afterEach(() => {
    for (const line of journalLines()) {
      for (const secret of SECRETS) {
        expect(line).not.toContain(secret);
      }
    }
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  afterAll(() => {
    rmSync(dbDir, { recursive: true, force: true });
  });

  describe('login', () => {
    it('входит с верным паролем без записей журнала', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      const res = fakeResponse();

      const result = await modules.service.login(email, PASSWORD, uniqueAddress(), res);

      expect(result).toMatchObject({ ok: true, trainer: { email } });
      expect(res.cookie).toHaveBeenCalledTimes(1);
      expect(journal()).toEqual([]);
    });

    it('пишет некорректный email без email и без пароля', async () => {
      const result = await modules.service.login(PASSWORD, PASSWORD, '203.0.113.5', fakeResponse());

      expect(result).toEqual({ ok: false, error: 'Проверьте введённые данные' });
      expect(journal()).toEqual([
        { time: START.toISOString(), event: 'login_failed', reason: 'invalid_input', address: '203.0.113.5' }
      ]);
    });

    it('пишет пустой пароль при корректном email с нормализованным email', async () => {
      const email = uniqueEmail('coach');

      const result = await modules.service.login(` ${email.toUpperCase()} `, '', '203.0.113.5', fakeResponse());

      expect(result).toEqual({ ok: false, error: 'Проверьте введённые данные' });
      expect(lastJournalEntry()).toMatchObject({
        event: 'login_failed',
        reason: 'invalid_input',
        email,
        address: '203.0.113.5'
      });
    });

    it('не учитывает некорректный ввод в лимитах', async () => {
      const address = uniqueAddress();
      for (let index = 0; index < 40; index += 1) {
        await modules.service.login('not-an-email', PASSWORD, address, fakeResponse());
      }
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);

      const result = await modules.service.login(email, PASSWORD, address, fakeResponse());

      expect(result).toMatchObject({ ok: true });
    });

    it('различает причины только в журнале', async () => {
      const ghost = uniqueEmail('ghost');
      const blocked = uniqueEmail('blocked');
      const active = uniqueEmail('active');
      await modules.insertTrainer(blocked, PASSWORD, 'blocked');
      await modules.insertTrainer(active, PASSWORD);
      const address = '::ffff:198.51.100.7';

      const results = [
        await modules.service.login(ghost, PASSWORD, address, fakeResponse()),
        await modules.service.login(blocked, PASSWORD, address, fakeResponse()),
        await modules.service.login(`  ${active.toUpperCase()}  `, WRONG_PASSWORD, address, fakeResponse())
      ];

      expect(results).toEqual([
        { ok: false, error: LOGIN_FAILED },
        { ok: false, error: LOGIN_FAILED },
        { ok: false, error: LOGIN_FAILED }
      ]);
      expect(journal()).toEqual([
        { time: START.toISOString(), event: 'login_failed', reason: 'unknown_account', email: ghost, address },
        { time: START.toISOString(), event: 'login_failed', reason: 'blocked_account', email: blocked, address },
        { time: START.toISOString(), event: 'login_failed', reason: 'wrong_password', email: active, address }
      ]);
    });

    it('ограничивает email после 10 неудач с любых адресов, в том числе с верным паролем, без bcrypt', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      for (let index = 0; index < 10; index += 1) {
        await loginTimes(email, WRONG_PASSWORD, 1, uniqueAddress());
      }
      compare.mockClear();
      const address = uniqueAddress();

      const result = await modules.service.login(email, PASSWORD, address, fakeResponse());

      expect(result).toEqual({ ok: false, error: LOGIN_LIMITED, retryAfterSeconds: 15 * 60 });
      expect(compare).not.toHaveBeenCalled();
      expect(lastJournalEntry()).toEqual({
        time: START.toISOString(),
        event: 'rate_limited',
        limit: 'login_account',
        email,
        address
      });
    });

    it('не ограничивает email после 9 неудач', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      await loginTimes(email, WRONG_PASSWORD, 9);

      const result = await modules.service.login(email, PASSWORD, uniqueAddress(), fakeResponse());

      expect(result).toMatchObject({ ok: true });
    });

    it('ограничивает несуществующий email так же', async () => {
      const ghost = uniqueEmail('ghost');
      await loginTimes(ghost, WRONG_PASSWORD, 10);

      const result = await modules.service.login(ghost, WRONG_PASSWORD, uniqueAddress(), fakeResponse());

      expect(result).toEqual({ ok: false, error: LOGIN_LIMITED, retryAfterSeconds: 15 * 60 });
    });

    it('ограничивает адрес после 30 неудач в разные учётки и сводит адреса одной /64', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      for (let index = 0; index < 30; index += 1) {
        await loginTimes(uniqueEmail('ghost'), WRONG_PASSWORD, 1, `2001:db8:aaaa:1::${(index + 1).toString(16)}`);
      }
      compare.mockClear();

      const limited = await modules.service.login(email, PASSWORD, '2001:db8:aaaa:1::ffff', fakeResponse());
      const other = await modules.service.login(email, PASSWORD, '2001:db8:aaaa:2::1', fakeResponse());

      expect(limited).toEqual({ ok: false, error: LOGIN_LIMITED, retryAfterSeconds: 15 * 60 });
      expect(compare).toHaveBeenCalledTimes(1);
      expect(other).toMatchObject({ ok: true });
      expect(journal()).toContainEqual({
        time: START.toISOString(),
        event: 'rate_limited',
        limit: 'login_address',
        email,
        address: '2001:db8:aaaa:1::ffff'
      });
    });

    it('сводит IPv4 и IPv4-mapped IPv6 к одному адресу', async () => {
      for (let index = 0; index < 15; index += 1) {
        await loginTimes(uniqueEmail('ghost'), WRONG_PASSWORD, 1, '192.0.2.10');
        await loginTimes(uniqueEmail('ghost'), WRONG_PASSWORD, 1, '::ffff:192.0.2.10');
      }

      const result = await modules.service.login(uniqueEmail('ghost'), WRONG_PASSWORD, '192.0.2.10', fakeResponse());

      expect(result).toMatchObject({ ok: false, error: LOGIN_LIMITED });
    });

    it('отказ по лимиту не продлевает ограничение, по сроку оно снимается', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      await loginTimes(email, WRONG_PASSWORD, 10);

      advance(14 * MINUTE_MS);
      const limited = await modules.service.login(email, PASSWORD, uniqueAddress(), fakeResponse());
      advance(MINUTE_MS);
      const released = await modules.service.login(email, PASSWORD, uniqueAddress(), fakeResponse());

      expect(limited).toEqual({ ok: false, error: LOGIN_LIMITED, retryAfterSeconds: 60 });
      expect(released).toMatchObject({ ok: true });
    });

    it('начинает новую серию неудач после окна', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      await loginTimes(email, WRONG_PASSWORD, 9);
      advance(15 * MINUTE_MS);
      await loginTimes(email, WRONG_PASSWORD, 9);

      const result = await modules.service.login(email, PASSWORD, uniqueAddress(), fakeResponse());

      expect(result).toMatchObject({ ok: true });
    });

    it('успешный вход обнуляет счёт email', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      await loginTimes(email, WRONG_PASSWORD, 9);
      await modules.service.login(email, PASSWORD, uniqueAddress(), fakeResponse());
      await loginTimes(email, WRONG_PASSWORD, 9);

      const result = await modules.service.login(email, PASSWORD, uniqueAddress(), fakeResponse());

      expect(result).toMatchObject({ ok: true });
    });

    it('успешный вход не обнуляет счёт адреса', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      const address = uniqueAddress();
      for (let index = 0; index < 29; index += 1) {
        await loginTimes(uniqueEmail('ghost'), WRONG_PASSWORD, 1, address);
      }
      const success = await modules.service.login(email, PASSWORD, address, fakeResponse());
      await loginTimes(uniqueEmail('ghost'), WRONG_PASSWORD, 1, address);

      const result = await modules.service.login(email, PASSWORD, address, fakeResponse());

      expect(success).toMatchObject({ ok: true });
      expect(result).toMatchObject({ ok: false, error: LOGIN_LIMITED });
    });

    it('параллельные попытки не превышают порог email: верная сверх порога получает 429 до bcrypt', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      const address = uniqueAddress();
      const passwords = [...Array.from({ length: 10 }, () => WRONG_PASSWORD), PASSWORD];

      const results = await Promise.all(
        passwords.map(password => modules.service.login(email, password, address, fakeResponse()))
      );

      expect(results.slice(0, 10)).toEqual(Array.from({ length: 10 }, () => ({ ok: false, error: LOGIN_FAILED })));
      expect(results[10]).toEqual({ ok: false, error: LOGIN_LIMITED, retryAfterSeconds: 1 });
      expect(compare).toHaveBeenCalledTimes(10);
      const events = journalEvents();
      expect(events.filter(event => event === 'login_failed:wrong_password')).toHaveLength(10);
      expect(events.filter(event => event.startsWith('rate_limited'))).toEqual(['rate_limited:login_account']);
    });

    it('параллельные попытки не превышают порог адреса', async () => {
      const address = uniqueAddress();

      const results = await Promise.all(
        Array.from({ length: 31 }, () =>
          modules.service.login(uniqueEmail('ghost'), WRONG_PASSWORD, address, fakeResponse())
        )
      );

      expect(results.at(-1)).toEqual({ ok: false, error: LOGIN_LIMITED, retryAfterSeconds: 1 });
      const events = journalEvents();
      expect(events.filter(event => event === 'login_failed:unknown_account')).toHaveLength(30);
      expect(events.filter(event => event.startsWith('rate_limited'))).toEqual(['rate_limited:login_address']);
    });

    it('снимает резервы при исключении: ошибка сервера не занимает место до порога', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      const address = uniqueAddress();
      await loginTimes(email, WRONG_PASSWORD, 9, address);

      await expect(modules.service.login(email, PASSWORD, address, throwingResponse())).rejects.toThrow(
        'cookie failed'
      );
      const result = await modules.service.login(email, PASSWORD, address, fakeResponse());

      expect(result).toMatchObject({ ok: true });
    });
  });

  describe('changeOwnPassword', () => {
    it('параллельные смены не превышают порог: верная сверх порога получает 429, пароль и сессии прежние', async () => {
      const auth = await createAuth();
      const session = modules.issueSession(auth.trainerId);
      const hash = modules.readPasswordHash(auth.trainerId);
      const passwords = [...Array.from({ length: 5 }, () => WRONG_PASSWORD), PASSWORD];

      const results = await Promise.all(
        passwords.map(currentPassword =>
          modules.service.changeOwnPassword(
            auth,
            { currentPassword, newPassword: NEW_PASSWORD },
            '203.0.113.9',
            fakeResponse()
          )
        )
      );

      expect(results.slice(0, 5)).toEqual(
        Array.from({ length: 5 }, () => ({ ok: false, status: 400, error: 'Неверный текущий пароль' }))
      );
      expect(results[5]).toEqual({ ok: false, status: 429, error: PASSWORD_LIMITED, retryAfterSeconds: 1 });
      expect(modules.readPasswordHash(auth.trainerId)).toBe(hash);
      expect(modules.sessionIds(auth.trainerId)).toEqual([session]);
    });

    it('снимает резерв при исключении', async () => {
      const auth = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 4);

      await expect(changeWithCorrectPassword(auth, throwingResponse())).rejects.toThrow('cookie failed');
      const result = await modules.service.changeOwnPassword(
        auth,
        { currentPassword: NEW_PASSWORD, newPassword: PASSWORD },
        '203.0.113.9',
        fakeResponse()
      );

      expect(result).toEqual({ ok: true });
    });

    it('меняет пароль с верным текущим паролем', async () => {
      const auth = await createAuth();
      const before = modules.readPasswordHash(auth.trainerId);
      const res = fakeResponse();

      const result = await changeWithCorrectPassword(auth, res);

      expect(result).toEqual({ ok: true });
      expect(modules.readPasswordHash(auth.trainerId)).not.toBe(before);
      expect(res.cookie).toHaveBeenCalledTimes(1);
      expect(journal()).toEqual([]);
    });

    it('не ограничивает после 4 неверных текущих паролей', async () => {
      const auth = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 4);

      expect(await changeWithCorrectPassword(auth)).toEqual({ ok: true });
    });

    it('после 5 неверных отклоняет и верный пароль без bcrypt, пароль и сессии прежние', async () => {
      const auth = await createAuth();
      const session = modules.issueSession(auth.trainerId);
      const hash = modules.readPasswordHash(auth.trainerId);
      await changeTimes(auth, WRONG_PASSWORD, 5);
      compare.mockClear();
      const res = fakeResponse();

      const result = await changeWithCorrectPassword(auth, res);

      expect(result).toEqual({ ok: false, status: 429, error: PASSWORD_LIMITED, retryAfterSeconds: 15 * 60 });
      expect(compare).not.toHaveBeenCalled();
      expect(res.cookie).not.toHaveBeenCalled();
      expect(modules.readPasswordHash(auth.trainerId)).toBe(hash);
      expect(modules.sessionIds(auth.trainerId)).toEqual([session]);
      expect(lastJournalEntry()).toEqual({
        time: START.toISOString(),
        event: 'rate_limited',
        limit: 'password_check',
        email: auth.email,
        address: '203.0.113.9'
      });
    });

    it('ограничивает учётку, а не сессию или адрес', async () => {
      const auth = await createAuth();
      const other = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 5);

      expect(await changeWithCorrectPassword(other)).toEqual({ ok: true });
    });

    it('начинает новую серию после окна', async () => {
      const auth = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 4);
      advance(15 * MINUTE_MS);
      await changeTimes(auth, WRONG_PASSWORD, 4);

      expect(await changeWithCorrectPassword(auth)).toEqual({ ok: true });
    });

    it('снимает ограничение по сроку, отказ по лимиту его не продлевает', async () => {
      const auth = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 5);
      advance(15 * MINUTE_MS - 1000);
      const limited = await changeWithCorrectPassword(auth);
      advance(1000);

      expect(limited).toMatchObject({ status: 429, retryAfterSeconds: 1 });
      expect(await changeWithCorrectPassword(auth)).toEqual({ ok: true });
    });

    it('успешная смена не обнуляет счёт', async () => {
      const auth = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 4);
      expect(await changeWithCorrectPassword(auth)).toEqual({ ok: true });
      await changeTimes(auth, PASSWORD, 1);

      const result = await modules.service.changeOwnPassword(
        auth,
        { currentPassword: NEW_PASSWORD, newPassword: PASSWORD },
        '203.0.113.9',
        fakeResponse()
      );

      expect(result).toMatchObject({ ok: false, status: 429 });
    });
  });
});
