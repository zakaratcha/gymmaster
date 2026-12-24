/* eslint-disable sonarjs/no-hardcoded-ip -- адреса клиентов — входные данные тестов */
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

import type { DatabaseService } from '../db/database.service.ts';
import type { AuthService, LoginOutcome } from './auth.service.ts';
import type { AuthContext } from './authContext.ts';
import type { AuthSettings } from './authSettings.models.ts';
import type { RateLimitsService } from './rateLimits.service.ts';
import type { SessionsService } from './sessions.service.ts';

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
const WRONG_CURRENT_PASSWORD = 'Неверный текущий пароль';

/** Провайдеры нового модуля входа: у каждого модуля свои, пустые счётчики. */
type AuthProviders = {
  readonly service: AuthService;
  readonly sessions: SessionsService;
  readonly rateLimits: RateLimitsService;
  readonly database: DatabaseService;
};

type Modules = {
  readonly defaultSettings: AuthSettings;
  readonly RateLimitedError: typeof import('../common/domainErrors.ts').RateLimitedError;
  readonly ValidationError: typeof import('../common/domainErrors.ts').ValidationError;
  readonly toAccountLimitKey: (typeof import('./auth.mapper.ts'))['toAccountLimitKey'];
  readonly toClientAddressKey: (typeof import('./clientAddress.utils.ts'))['toClientAddressKey'];
  createAuthProviders(settings?: AuthSettings): Promise<AuthProviders>;
  insertTrainer(email: string, password: string, status?: 'active' | 'blocked'): Promise<string>;
  readPasswordHash(id: string): string | undefined;
  issueSession(trainerId: string): string;
  sessionIds(trainerId: string): readonly string[];
  close(): void;
};

async function loadModules(): Promise<Modules> {
  const { Test } = await import('@nestjs/testing');
  const { migrate } = await import('../db/migrate.ts');
  const { DatabaseModule } = await import('../db/database.module.ts');
  const { DatabaseService } = await import('../db/database.service.ts');
  const { sessions, trainers } = await import('../db/schema.ts');
  const { RateLimitedError, ValidationError } = await import('../common/domainErrors.ts');
  const { AuthModule } = await import('./auth.module.ts');
  const { AuthService } = await import('./auth.service.ts');
  const { toAccountLimitKey } = await import('./auth.mapper.ts');
  const { DEFAULT_AUTH_SETTINGS } = await import('./authSettings.models.ts');
  const { AuthSettingsModule } = await import('./authSettings.module.ts');
  const { toClientAddressKey } = await import('./clientAddress.utils.ts');
  const { RateLimitsService } = await import('./rateLimits.service.ts');
  const { SessionsService } = await import('./sessions.service.ts');
  const database = DatabaseService.open();

  async function createAuthProviders(settings: AuthSettings = DEFAULT_AUTH_SETTINGS): Promise<AuthProviders> {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthSettingsModule.forRoot(settings), DatabaseModule.forRoot(database), AuthModule]
    }).compile();
    return {
      service: moduleRef.get(AuthService),
      sessions: moduleRef.get(SessionsService),
      rateLimits: moduleRef.get(RateLimitsService),
      database: moduleRef.get(DatabaseService)
    };
  }

  // У всех модулей одно соединение, открытое здесь; сессии выдаёт первый модуль.
  const { sessions: sessionsService } = await createAuthProviders();
  migrate(database);

  const readPasswordHash = (id: string): string | undefined =>
    database.db.select().from(trainers).where(eq(trainers.id, id)).get()?.password;

  return {
    defaultSettings: DEFAULT_AUTH_SETTINGS,
    RateLimitedError,
    ValidationError,
    toAccountLimitKey,
    toClientAddressKey,
    createAuthProviders,
    async insertTrainer(email, password, status = 'active') {
      const id = randomUUID();
      const now = new Date().toISOString();
      const hash = await bcrypt.hash(password, 4);
      database.db
        .insert(trainers)
        .values({ id, email, password: hash, status, admin: 0, createdAt: now, updatedAt: now })
        .run();
      return id;
    },
    readPasswordHash,
    issueSession(trainerId) {
      const token = sessionsService.issue(trainerId, readPasswordHash(trainerId) ?? '');
      if (token === undefined) {
        throw new Error('Сессия не выдана');
      }
      return token;
    },
    sessionIds(trainerId) {
      return database.db
        .select()
        .from(sessions)
        .where(eq(sessions.trainerId, trainerId))
        .all()
        .map(session => session.id);
    },
    close: () => database.close()
  };
}

/** Доменный отказ как значение: параллельные вызовы сравниваются списком. */
type Rejection = { readonly status: number; readonly error: string; readonly retryAfterSeconds?: number };

function limited(message: string, retryAfterSeconds: number): Rejection {
  return { status: 429, error: message, retryAfterSeconds };
}

async function settle<T>(pending: Promise<T>): Promise<T | Rejection> {
  try {
    return await pending;
  } catch (error) {
    if (error instanceof modules.RateLimitedError) {
      return limited(error.error, error.retryAfterSeconds);
    }
    if (error instanceof modules.ValidationError) {
      return { status: 400, error: error.error };
    }
    throw error;
  }
}

/** Исключение, с которым завершился вызов; без исключения тест падает. */
async function rejectionOf(pending: Promise<unknown>): Promise<unknown> {
  try {
    await pending;
  } catch (error) {
    return error;
  }
  throw new Error('Ожидался отказ');
}

/** Ожидает отказ по лимиту с текстом и, если задано, с `retryAfterSeconds`. */
async function expectRateLimited(
  pending: Promise<unknown>,
  message: string,
  retryAfterSeconds?: number
): Promise<void> {
  const error = await rejectionOf(pending);
  expect(error).toBeInstanceOf(modules.RateLimitedError);
  expect(error).toMatchObject(
    retryAfterSeconds === undefined ? { error: message } : { error: message, retryAfterSeconds }
  );
}

async function expectWrongCurrentPassword(pending: Promise<unknown>): Promise<void> {
  const error = await rejectionOf(pending);
  expect(error).toBeInstanceOf(modules.ValidationError);
  expect(error).toMatchObject({ error: WRONG_CURRENT_PASSWORD });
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
let providers: AuthProviders;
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

/** Настройки по умолчанию, где у названных лимитов порог — одно событие. */
function settingsWithSingleEventLimits(...names: readonly (keyof AuthSettings['rateLimits'])[]): AuthSettings {
  const rule = { maxEvents: 1, windowMs: 15 * MINUTE_MS, lockoutMs: 15 * MINUTE_MS };
  const rateLimits = { ...modules.defaultSettings.rateLimits };
  for (const name of names) {
    rateLimits[name] = rule;
  }
  return { ...modules.defaultSettings, rateLimits };
}

function login(email: string, password: string, address: string): Promise<LoginOutcome> {
  return providers.service.login({ email, password }, address);
}

function tokenOf(outcome: LoginOutcome | Rejection): string | undefined {
  return 'token' in outcome ? outcome.token : undefined;
}

async function loginTimes(email: string, password: string, times: number, address = uniqueAddress()): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    const result = await login(email, password, address);
    expect(result).toEqual({ ok: false, error: LOGIN_FAILED });
  }
}

async function createAuth(): Promise<AuthContext> {
  const email = uniqueEmail('coach');
  const trainerId = await modules.insertTrainer(email, PASSWORD);
  return { trainerId, email, status: 'active', roles: ['trainer'] };
}

function changePassword(auth: AuthContext, currentPassword: string, newPassword = NEW_PASSWORD): Promise<string> {
  return providers.service.changePassword(auth, { currentPassword, newPassword }, '203.0.113.9');
}

async function changeTimes(auth: AuthContext, currentPassword: string, times: number): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await expectWrongCurrentPassword(changePassword(auth, currentPassword));
  }
}

function changeWithCorrectPassword(auth: AuthContext): Promise<string> {
  return changePassword(auth, PASSWORD);
}

/** Смена прошла: возвращён токен новой сессии, и это единственная сессия учётки. */
async function expectChanged(pending: Promise<string>, auth: AuthContext): Promise<void> {
  const token = await pending;
  expect(modules.sessionIds(auth.trainerId)).toEqual([token]);
}

describe('журнал и лимиты входа и смены пароля', () => {
  beforeAll(async () => {
    modules = await loadModules();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(START);
    providers = await modules.createAuthProviders();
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
    modules.close();
    rmSync(dbDir, { recursive: true, force: true });
  });

  describe('login', () => {
    it('входит с верным паролем без записей журнала', async () => {
      const email = uniqueEmail('coach');
      const trainerId = await modules.insertTrainer(email, PASSWORD);

      const result = await login(email, PASSWORD, uniqueAddress());

      expect(result).toMatchObject({ ok: true, trainer: { email } });
      expect(modules.sessionIds(trainerId)).toEqual([tokenOf(result)]);
      expect(journal()).toEqual([]);
    });

    it('пишет некорректный email без email и без пароля', async () => {
      const result = await login(PASSWORD, PASSWORD, '203.0.113.5');

      expect(result).toEqual({ ok: false, error: 'Проверьте введённые данные' });
      expect(journal()).toEqual([
        { time: START.toISOString(), event: 'login_failed', reason: 'invalid_input', address: '203.0.113.5' }
      ]);
    });

    it('пишет пустой пароль при корректном email с нормализованным email', async () => {
      const email = uniqueEmail('coach');

      const result = await login(` ${email.toUpperCase()} `, '', '203.0.113.5');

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
        await login('not-an-email', PASSWORD, address);
      }
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);

      const result = await login(email, PASSWORD, address);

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
        await login(ghost, PASSWORD, address),
        await login(blocked, PASSWORD, address),
        await login(`  ${active.toUpperCase()}  `, WRONG_PASSWORD, address)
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

      await expectRateLimited(login(email, PASSWORD, address), LOGIN_LIMITED, 15 * 60);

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

      const result = await login(email, PASSWORD, uniqueAddress());

      expect(result).toMatchObject({ ok: true });
    });

    it('ограничивает несуществующий email так же', async () => {
      const ghost = uniqueEmail('ghost');
      await loginTimes(ghost, WRONG_PASSWORD, 10);

      await expectRateLimited(login(ghost, WRONG_PASSWORD, uniqueAddress()), LOGIN_LIMITED, 15 * 60);
    });

    it('ограничивает адрес после 30 неудач в разные учётки и сводит адреса одной /64', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      for (let index = 0; index < 30; index += 1) {
        await loginTimes(uniqueEmail('ghost'), WRONG_PASSWORD, 1, `2001:db8:aaaa:1::${(index + 1).toString(16)}`);
      }
      compare.mockClear();

      const limitedLogin = await settle(login(email, PASSWORD, '2001:db8:aaaa:1::ffff'));
      const other = await login(email, PASSWORD, '2001:db8:aaaa:2::1');

      expect(limitedLogin).toEqual(limited(LOGIN_LIMITED, 15 * 60));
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

      await expectRateLimited(login(uniqueEmail('ghost'), WRONG_PASSWORD, '192.0.2.10'), LOGIN_LIMITED);
    });

    it('отказ по лимиту не продлевает ограничение, по сроку оно снимается', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      await loginTimes(email, WRONG_PASSWORD, 10);

      advance(14 * MINUTE_MS);
      const limitedLogin = await settle(login(email, PASSWORD, uniqueAddress()));
      advance(MINUTE_MS);
      const released = await login(email, PASSWORD, uniqueAddress());

      expect(limitedLogin).toEqual(limited(LOGIN_LIMITED, 60));
      expect(released).toMatchObject({ ok: true });
    });

    it('начинает новую серию неудач после окна', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      await loginTimes(email, WRONG_PASSWORD, 9);
      advance(15 * MINUTE_MS);
      await loginTimes(email, WRONG_PASSWORD, 9);

      const result = await login(email, PASSWORD, uniqueAddress());

      expect(result).toMatchObject({ ok: true });
    });

    it('успешный вход обнуляет счёт email', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      await loginTimes(email, WRONG_PASSWORD, 9);
      await login(email, PASSWORD, uniqueAddress());
      await loginTimes(email, WRONG_PASSWORD, 9);

      const result = await login(email, PASSWORD, uniqueAddress());

      expect(result).toMatchObject({ ok: true });
    });

    it('успешный вход не обнуляет счёт адреса', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      const address = uniqueAddress();
      for (let index = 0; index < 29; index += 1) {
        await loginTimes(uniqueEmail('ghost'), WRONG_PASSWORD, 1, address);
      }
      const success = await login(email, PASSWORD, address);
      await loginTimes(uniqueEmail('ghost'), WRONG_PASSWORD, 1, address);

      const result = await settle(login(email, PASSWORD, address));

      expect(success).toMatchObject({ ok: true });
      expect(result).toMatchObject({ status: 429, error: LOGIN_LIMITED });
    });

    it('параллельные попытки не превышают порог email: верная сверх порога получает 429 до bcrypt', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      const address = uniqueAddress();
      const passwords = [...Array.from({ length: 10 }, () => WRONG_PASSWORD), PASSWORD];

      const results = await Promise.all(passwords.map(password => settle(login(email, password, address))));

      expect(results.slice(0, 10)).toEqual(Array.from({ length: 10 }, () => ({ ok: false, error: LOGIN_FAILED })));
      expect(results[10]).toEqual(limited(LOGIN_LIMITED, 1));
      expect(compare).toHaveBeenCalledTimes(10);
      const events = journalEvents();
      expect(events.filter(event => event === 'login_failed:wrong_password')).toHaveLength(10);
      expect(events.filter(event => event.startsWith('rate_limited'))).toEqual(['rate_limited:login_account']);
    });

    it('параллельные попытки не превышают порог адреса', async () => {
      const address = uniqueAddress();

      const results = await Promise.all(
        Array.from({ length: 31 }, () => settle(login(uniqueEmail('ghost'), WRONG_PASSWORD, address)))
      );

      expect(results.at(-1)).toEqual(limited(LOGIN_LIMITED, 1));
      const events = journalEvents();
      expect(events.filter(event => event === 'login_failed:unknown_account')).toHaveLength(30);
      expect(events.filter(event => event.startsWith('rate_limited'))).toEqual(['rate_limited:login_address']);
    });

    it('снимает резервы при исключении: ошибка сервера не занимает место до порога', async () => {
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      const address = uniqueAddress();
      await loginTimes(email, WRONG_PASSWORD, 9, address);
      vi.spyOn(providers.sessions, 'issue').mockImplementationOnce(() => {
        throw new Error('session failed');
      });

      await expect(login(email, PASSWORD, address)).rejects.toThrow('session failed');
      const result = await login(email, PASSWORD, address);

      expect(result).toMatchObject({ ok: true });
    });

    it('резерв берётся синхронно при вызове', async () => {
      providers = await modules.createAuthProviders(settingsWithSingleEventLimits('loginAddress', 'loginAccount'));
      const email = uniqueEmail('coach');
      await modules.insertTrainer(email, PASSWORD);
      const address = uniqueAddress();

      const pending = settle(login(email, PASSWORD, address));
      const addressProbe = providers.rateLimits.loginAddress.reserve(modules.toClientAddressKey(address));
      const accountProbe = providers.rateLimits.loginAccount.reserve(modules.toAccountLimitKey(email));
      const result = await pending;

      expect(addressProbe.limited).toBe(true);
      expect(accountProbe.limited).toBe(true);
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
        passwords.map(currentPassword => settle(changePassword(auth, currentPassword)))
      );

      expect(results.slice(0, 5)).toEqual(
        Array.from({ length: 5 }, () => ({ status: 400, error: WRONG_CURRENT_PASSWORD }))
      );
      expect(results[5]).toEqual(limited(PASSWORD_LIMITED, 1));
      expect(modules.readPasswordHash(auth.trainerId)).toBe(hash);
      expect(modules.sessionIds(auth.trainerId)).toEqual([session]);
    });

    it('снимает резерв при исключении', async () => {
      const auth = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 4);
      vi.spyOn(providers.sessions, 'replacePasswordAndIssue').mockImplementationOnce(() => {
        throw new Error('session failed');
      });

      await expect(changeWithCorrectPassword(auth)).rejects.toThrow('session failed');

      await expectChanged(changeWithCorrectPassword(auth), auth);
    });

    it('меняет пароль с верным текущим паролем', async () => {
      const auth = await createAuth();
      const before = modules.readPasswordHash(auth.trainerId);

      const token = await changeWithCorrectPassword(auth);

      expect(modules.readPasswordHash(auth.trainerId)).not.toBe(before);
      expect(modules.sessionIds(auth.trainerId)).toEqual([token]);
      expect(journal()).toEqual([]);
    });

    it('не ограничивает после 4 неверных текущих паролей', async () => {
      const auth = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 4);

      await expectChanged(changeWithCorrectPassword(auth), auth);
    });

    it('после 5 неверных отклоняет и верный пароль без bcrypt, пароль и сессии прежние', async () => {
      const auth = await createAuth();
      const session = modules.issueSession(auth.trainerId);
      const hash = modules.readPasswordHash(auth.trainerId);
      await changeTimes(auth, WRONG_PASSWORD, 5);
      compare.mockClear();

      await expectRateLimited(changeWithCorrectPassword(auth), PASSWORD_LIMITED, 15 * 60);

      expect(compare).not.toHaveBeenCalled();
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

      await expectChanged(changeWithCorrectPassword(other), other);
    });

    it('начинает новую серию после окна', async () => {
      const auth = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 4);
      advance(15 * MINUTE_MS);
      await changeTimes(auth, WRONG_PASSWORD, 4);

      await expectChanged(changeWithCorrectPassword(auth), auth);
    });

    it('снимает ограничение по сроку, отказ по лимиту его не продлевает', async () => {
      const auth = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 5);
      advance(15 * MINUTE_MS - 1000);
      const limitedChange = await settle(changeWithCorrectPassword(auth));
      advance(1000);

      expect(limitedChange).toEqual(limited(PASSWORD_LIMITED, 1));
      await expectChanged(changeWithCorrectPassword(auth), auth);
    });

    it('успешная смена не обнуляет счёт', async () => {
      const auth = await createAuth();
      await changeTimes(auth, WRONG_PASSWORD, 4);
      await expectChanged(changeWithCorrectPassword(auth), auth);
      await changeTimes(auth, PASSWORD, 1);

      await expectRateLimited(changePassword(auth, NEW_PASSWORD, PASSWORD), PASSWORD_LIMITED);
    });

    it('резерв берётся синхронно при вызове', async () => {
      providers = await modules.createAuthProviders(settingsWithSingleEventLimits('passwordCheck'));
      const auth = await createAuth();

      const pending = settle(changeWithCorrectPassword(auth));
      const probe = providers.rateLimits.passwordCheck.reserve(auth.trainerId);
      const result = await pending;

      expect(probe.limited).toBe(true);
      expect(modules.sessionIds(auth.trainerId)).toEqual([result]);
    });
  });
});
