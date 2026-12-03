import type { NextFunction, Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';

import type { AuthContext } from '../auth/authContext.ts';
import { PROD_RATE_LIMIT_CONFIG } from '../auth/rateLimit.models.ts';
import { configureRateLimits } from '../auth/rateLimits.ts';
import { limitAdminAction } from './adminActionLimit.ts';

const ADMIN_LIMITED = 'Слишком много действий администратора. Повторите через несколько минут';

type FakeResponse = {
  readonly status: MockInstance<(code: number) => FakeResponse>;
  readonly set: MockInstance<(name: string, value: string) => FakeResponse>;
  readonly json: MockInstance<(body: unknown) => FakeResponse>;
};

function createResponse(): FakeResponse {
  const res: FakeResponse = {
    status: vi.fn(() => res),
    set: vi.fn(() => res),
    json: vi.fn(() => res)
  };
  return res;
}

function admin(trainerId: string): AuthContext {
  return { trainerId, email: `${trainerId}@local`, status: 'active', roles: ['trainer', 'platform_admin'] };
}

function createRequest(auth: AuthContext, body: unknown = {}): Request {
  return { auth, body, ip: '2001:db8:5::7' } as unknown as Request;
}

function runAction(auth: AuthContext, body?: unknown): { res: FakeResponse; next: MockInstance<() => void> } {
  const res = createResponse();
  const next = vi.fn<() => void>();
  limitAdminAction(createRequest(auth, body), res as unknown as Response, next as NextFunction);
  return { res, next };
}

describe('limitAdminAction', () => {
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
      const { res, next } = runAction(auth);
      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    }

    expect(runAction(auth).next).toHaveBeenCalledTimes(1);
    expect(runAction(auth).next).not.toHaveBeenCalled();
  });

  it('отклоняет 31-е действие ответом 429 с Retry-After без next()', () => {
    const auth = admin('admin-b');
    for (let index = 0; index < 30; index += 1) {
      runAction(auth);
    }

    const { res, next } = runAction(auth);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.set).toHaveBeenCalledWith('Retry-After', String(15 * 60));
    expect(res.json).toHaveBeenCalledWith({ error: ADMIN_LIMITED });
  });

  it('не касается другого администратора', () => {
    const auth = admin('admin-c');
    for (let index = 0; index < 30; index += 1) {
      runAction(auth);
    }

    expect(runAction(admin('admin-d')).next).toHaveBeenCalledTimes(1);
  });

  it('пишет rate_limited admin_action с email и адресом без пароля из тела', () => {
    const auth = admin('admin-e');
    for (let index = 0; index < 30; index += 1) {
      runAction(auth, { password: 'temp-pass-1' });
    }
    expect(warn).not.toHaveBeenCalled();

    runAction(auth, { password: 'temp-pass-1' });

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
});
