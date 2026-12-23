import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

import type { AuthContext } from '../auth/authContext.ts';
import { PROD_RATE_LIMIT_CONFIG } from '../auth/rateLimit.models.ts';
import { configureRateLimits } from '../auth/rateLimits.ts';
import { RateLimitedError } from '../common/domainErrors.ts';
import { AdminActionLimitGuard } from './adminActionLimit.guard.ts';

const ADMIN_LIMITED = 'Слишком много действий администратора. Повторите через несколько минут';

function admin(trainerId: string): AuthContext {
  return { trainerId, email: `${trainerId}@local`, status: 'active', roles: ['trainer', 'platform_admin'] };
}

function createRequest(auth: AuthContext, body: unknown = {}): Request {
  return { auth, body, ip: '2001:db8:5::7' } as unknown as Request;
}

function createContext(req: Request): ExecutionContext {
  return { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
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

describe('AdminActionLimitGuard', () => {
  // Один guard на все случаи и до `configureRateLimits` в `beforeEach`: лимитеры он берёт при каждом запросе.
  const guard = new AdminActionLimitGuard();

  function runAction(auth: AuthContext, body?: unknown): boolean {
    return guard.canActivate(createContext(createRequest(auth, body)));
  }

  let warn: MockInstance<(...args: unknown[]) => void>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T10:00:00.000Z'));
    configureRateLimits(PROD_RATE_LIMIT_CONFIG);
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {
      // журнал не выводится в консоль тестов
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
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

  it('берёт лимитеры при каждом запросе', () => {
    const auth = admin('admin-f');
    for (let index = 0; index < 30; index += 1) {
      runAction(auth);
    }

    configureRateLimits(PROD_RATE_LIMIT_CONFIG);

    expect(runAction(auth)).toBe(true);
  });
});
