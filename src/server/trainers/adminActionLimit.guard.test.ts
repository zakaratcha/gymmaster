import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ExecutionContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

import { AuthModule } from '../auth/auth.module.ts';
import { type AuthContext, writeCurrentTrainer } from '../auth/authContext.ts';
import { DEFAULT_AUTH_SETTINGS } from '../auth/authSettings.models.ts';
import { AuthSettingsModule } from '../auth/authSettings.module.ts';
import { RateLimitsService } from '../auth/rateLimits.service.ts';
import { RateLimitedError } from '../common/domainErrors.ts';
import { DatabaseModule } from '../db/database.module.ts';
import { DatabaseService } from '../db/database.service.ts';
import { AdminActionLimitGuard } from './adminActionLimit.guard.ts';
import { TrainersModule } from './trainers.module.ts';

// Временная БД вместо dev-БД; открывается в `beforeAll`, после того как задан путь.
const dbDir = mkdtempSync(path.join(tmpdir(), 'gm-admin-action-limit-'));
process.env.GYMMASTER_DB_PATH = path.join(dbDir, 'test.db');

const ADMIN_LIMITED = 'Слишком много действий администратора. Повторите через несколько минут';

function admin(trainerId: string): AuthContext {
  return { trainerId, email: `${trainerId}@local`, status: 'active', roles: ['trainer', 'platform_admin'] };
}

function createRequest(body: unknown = {}): Request {
  return { body, ip: '2001:db8:5::7' } as unknown as Request;
}

/** Контекст запроса с вошедшим тренером: его записывает `writeCurrentTrainer`, как `AuthGuard`. */
function createContext(req: Request, auth: AuthContext): ExecutionContext {
  const context = { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
  writeCurrentTrainer(context, auth);
  return context;
}

/** Исключение из `action`; `undefined` — действие прошло без исключения. */
function catchError(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    return error;
  }

  return undefined;
}

/** Приложение из модулей входа и учёток: guard — из модуля учёток, лимиты входа — из модуля входа. */
type AppProviders = {
  readonly guard: AdminActionLimitGuard;
  readonly loginRateLimits: RateLimitsService;
};

async function createAppProviders(database: DatabaseService): Promise<AppProviders> {
  const moduleRef = await Test.createTestingModule({
    imports: [
      AuthSettingsModule.forRoot(DEFAULT_AUTH_SETTINGS),
      DatabaseModule.forRoot(database),
      AuthModule,
      TrainersModule
    ]
  }).compile();
  return {
    guard: moduleRef.get(AdminActionLimitGuard, { strict: false }),
    // `strict`: без него `get` ищет по всему приложению, а нужен экземпляр модуля входа.
    loginRateLimits: moduleRef.select(AuthModule).get(RateLimitsService, { strict: true })
  };
}

describe('AdminActionLimitGuard', () => {
  let database: DatabaseService;
  let providers: AppProviders;

  function runAction(auth: AuthContext, body?: unknown, guard = providers.guard): boolean {
    return guard.canActivate(createContext(createRequest(body), auth));
  }

  let warn: MockInstance<(...args: unknown[]) => void>;

  beforeAll(() => {
    database = DatabaseService.open();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'));
    providers = await createAppProviders(database);
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {
      // журнал не выводится в консоль тестов
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  afterAll(() => {
    database.close();
    rmSync(dbDir, { recursive: true, force: true });
  });

  it('пропускает действия ниже порога и учитывает их', () => {
    const auth = admin('admin-a');

    for (let index = 0; index < 29; index += 1) {
      expect(runAction(auth)).toBe(true);
    }

    expect(runAction(auth)).toBe(true);
    expect(() => runAction(auth)).toThrow(RateLimitedError);
  });

  it('отклоняет 31-е действие ответом 429 с Retry-After без next()', () => {
    const auth = admin('admin-b');
    for (let index = 0; index < 30; index += 1) {
      runAction(auth);
    }

    const error = catchError(() => runAction(auth));

    expect(error).toBeInstanceOf(RateLimitedError);
    expect(error).toMatchObject({ status: 429, error: ADMIN_LIMITED, retryAfterSeconds: 15 * 60 });
  });

  it('не касается другого администратора', () => {
    const auth = admin('admin-c');
    for (let index = 0; index < 30; index += 1) {
      runAction(auth);
    }

    expect(runAction(admin('admin-d'))).toBe(true);
  });

  it('пишет rate_limited admin_action с email и адресом без пароля из тела', () => {
    const auth = admin('admin-e');
    for (let index = 0; index < 30; index += 1) {
      runAction(auth, { password: 'temp-pass-1' });
    }
    expect(warn).not.toHaveBeenCalled();

    expect(() => runAction(auth, { password: 'temp-pass-1' })).toThrow(RateLimitedError);

    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0]?.[0]);
    expect(line).not.toContain('temp-pass-1');
    expect(JSON.parse(line.slice('auth-journal '.length))).toEqual({
      time: '2026-12-03T10:00:00.000Z',
      event: 'rate_limited',
      limit: 'admin_action',
      email: 'admin-e@local',
      address: '2001:db8:5::7'
    });
  });

  it('у нового экземпляра лимитов счётчики пустые', async () => {
    const auth = admin('admin-f');
    for (let index = 0; index < 30; index += 1) {
      runAction(auth);
    }

    const next = await createAppProviders(database);

    expect(() => runAction(auth)).toThrow(RateLimitedError);
    expect(runAction(auth, undefined, next.guard)).toBe(true);
  });

  it('guard и вход одного приложения пользуются одним экземпляром', () => {
    const auth = admin('admin-g');
    for (let index = 0; index < 30; index += 1) {
      providers.loginRateLimits.adminAction.record(auth.trainerId);
    }

    expect(() => runAction(auth)).toThrow(RateLimitedError);
  });
});
