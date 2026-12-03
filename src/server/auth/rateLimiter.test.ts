import { describe, expect, it, vi } from 'vitest';

import type { RateLimitAttempt, RateLimitEvictionSummary, RateLimitRule } from './rateLimit.models.ts';
import {
  EVICTION_BATCH,
  MAX_TRACKED_KEYS,
  PENDING_RETRY_AFTER_MS,
  RateLimiter,
  type RateLimiterOptions,
  toRetryAfterSeconds
} from './rateLimiter.ts';

const RULE: RateLimitRule = { maxEvents: 3, windowMs: 1000, lockoutMs: 500 };

type Clock = {
  now(): number;
  advance(ms: number): void;
};

function createClock(start = 10_000): Clock {
  let current = start;
  return {
    now: () => current,
    advance(ms) {
      current += ms;
    }
  };
}

function createLimiter(clock: Clock, options: Omit<RateLimiterOptions, 'now'> = {}): RateLimiter {
  return new RateLimiter(RULE, { ...options, now: clock.now });
}

function recordTimes(limiter: RateLimiter, key: string, times: number): void {
  for (let index = 0; index < times; index += 1) {
    limiter.record(key);
  }
}

function lock(limiter: RateLimiter, key: string): void {
  recordTimes(limiter, key, RULE.maxEvents);
}

function reserve(limiter: RateLimiter, key: string): RateLimitAttempt {
  const reservation = limiter.reserve(key);
  if (reservation.limited) {
    throw new Error(`Резерв ${key} отклонён`);
  }

  return reservation.attempt;
}

/** Резерв `a` вытеснен пачкой при переполнении, по ключу `a` взят новый резерв (ёмкость 2, пачка 1). */
function evictReservedEntry(limiter: RateLimiter): { evicted: RateLimitAttempt; current: RateLimitAttempt } {
  const evicted = reserve(limiter, 'a');
  recordTimes(limiter, 'b', 2);
  limiter.record('c');
  const current = reserve(limiter, 'a');
  return { evicted, current };
}

describe('RateLimiter', () => {
  it('не ограничивает ниже порога', () => {
    const limiter = createLimiter(createClock());

    recordTimes(limiter, 'a', RULE.maxEvents - 1);

    expect(limiter.check('a')).toEqual({ limited: false });
  });

  it('ограничивает на maxEvents-м событии и сообщает время до снятия', () => {
    const clock = createClock();
    const limiter = createLimiter(clock);

    lock(limiter, 'a');
    clock.advance(200);

    expect(limiter.check('a')).toEqual({ limited: true, retryAfterMs: RULE.lockoutMs - 200 });
  });

  it('снимает ограничение по сроку и начинает счёт заново', () => {
    const clock = createClock();
    const limiter = createLimiter(clock);

    lock(limiter, 'a');
    clock.advance(RULE.lockoutMs);

    expect(limiter.check('a')).toEqual({ limited: false });
    recordTimes(limiter, 'a', RULE.maxEvents - 1);
    expect(limiter.check('a')).toEqual({ limited: false });
    limiter.record('a');
    expect(limiter.check('a').limited).toBe(true);
  });

  it('начинает новую серию, если окно от первого события прошло', () => {
    const clock = createClock();
    const limiter = createLimiter(clock);

    recordTimes(limiter, 'a', RULE.maxEvents - 1);
    clock.advance(RULE.windowMs);
    recordTimes(limiter, 'a', RULE.maxEvents - 1);

    expect(limiter.check('a')).toEqual({ limited: false });
  });

  it('считает серию от первого события, а не от последнего', () => {
    const clock = createClock();
    const limiter = createLimiter(clock);

    limiter.record('a');
    clock.advance(RULE.windowMs - 1);
    limiter.record('a');
    limiter.record('a');

    expect(limiter.check('a').limited).toBe(true);
  });

  it('reset обнуляет счёт и снимает ограничение', () => {
    const limiter = createLimiter(createClock());

    recordTimes(limiter, 'a', RULE.maxEvents - 1);
    limiter.reset('a');
    recordTimes(limiter, 'a', RULE.maxEvents - 1);
    expect(limiter.check('a')).toEqual({ limited: false });

    limiter.record('a');
    limiter.reset('a');
    expect(limiter.check('a')).toEqual({ limited: false });
    expect(limiter.size).toBe(0);
  });

  it('считает ключи независимо', () => {
    const limiter = createLimiter(createClock());

    lock(limiter, 'a');
    recordTimes(limiter, 'b', RULE.maxEvents - 1);

    expect(limiter.check('a').limited).toBe(true);
    expect(limiter.check('b')).toEqual({ limited: false });
  });

  it('check и record во время ограничения не продлевают его', () => {
    const clock = createClock();
    const limiter = createLimiter(clock);

    lock(limiter, 'a');
    clock.advance(RULE.lockoutMs - 1);
    expect(limiter.check('a')).toEqual({ limited: true, retryAfterMs: 1 });
    limiter.record('a');
    clock.advance(1);

    expect(limiter.check('a')).toEqual({ limited: false });
  });

  describe('резервы попыток в обработке', () => {
    it('отказывает, когда счёт серии вместе с резервами достигает порога', () => {
      const limiter = createLimiter(createClock());

      limiter.record('a');
      reserve(limiter, 'a');
      reserve(limiter, 'a');

      expect(limiter.reserve('a')).toEqual({ limited: true, retryAfterMs: PENDING_RETRY_AFTER_MS });
      expect(limiter.check('a')).toEqual({ limited: true, retryAfterMs: PENDING_RETRY_AFTER_MS });
    });

    it('не считает события истёкшей серии', () => {
      const clock = createClock();
      const limiter = createLimiter(clock);

      recordTimes(limiter, 'a', RULE.maxEvents - 1);
      clock.advance(RULE.windowMs);
      reserve(limiter, 'a');
      reserve(limiter, 'a');

      expect(limiter.check('a')).toEqual({ limited: false });
    });

    it('fail() учитывает событие и на пороге ставит блокировку', () => {
      const limiter = createLimiter(createClock());

      recordTimes(limiter, 'a', RULE.maxEvents - 1);
      reserve(limiter, 'a').fail();

      expect(limiter.check('a')).toEqual({ limited: true, retryAfterMs: RULE.lockoutMs });
    });

    it('release() снимает резерв без события', () => {
      const limiter = createLimiter(createClock());

      recordTimes(limiter, 'a', RULE.maxEvents - 1);
      reserve(limiter, 'a').release();

      expect(limiter.check('a')).toEqual({ limited: false });
      limiter.record('a');
      expect(limiter.check('a')).toEqual({ limited: true, retryAfterMs: RULE.lockoutMs });
    });

    it('release() удаляет запись без счёта и резервов', () => {
      const limiter = createLimiter(createClock());

      reserve(limiter, 'a').release();

      expect(limiter.size).toBe(0);
    });

    it('срабатывает только первый вызов fail() или release()', () => {
      const limiter = createLimiter(createClock());

      const failed = reserve(limiter, 'a');
      failed.fail();
      failed.fail();
      failed.release();
      const released = reserve(limiter, 'a');
      released.release();
      released.fail();
      released.release();

      limiter.record('a');
      expect(limiter.check('a')).toEqual({ limited: false });
      limiter.record('a');
      expect(limiter.check('a')).toEqual({ limited: true, retryAfterMs: RULE.lockoutMs });
    });

    it('reset сохраняет резервы', () => {
      const limiter = createLimiter(createClock());

      limiter.record('a');
      reserve(limiter, 'a');
      reserve(limiter, 'a');
      limiter.reset('a');

      expect(limiter.size).toBe(1);
      reserve(limiter, 'a');
      expect(limiter.check('a')).toEqual({ limited: true, retryAfterMs: PENDING_RETRY_AFTER_MS });
    });

    it('считает запись с резервом непросроченной', () => {
      const clock = createClock();
      const onEvicted = vi.fn<(summary: RateLimitEvictionSummary) => void>();
      const limiter = createLimiter(clock, { maxTrackedKeys: 2, evictionBatch: 1, onEvicted });

      reserve(limiter, 'held');
      clock.advance(RULE.windowMs + RULE.lockoutMs);
      limiter.record('fresh');

      limiter.record('new');

      expect(onEvicted).toHaveBeenCalledWith({ evicted: 1, evictedLocked: 0, maxEvictedCount: 0 });
      expect(limiter.size).toBe(2);
    });

    it('вытесняет по count + pending', () => {
      const onEvicted = vi.fn<(summary: RateLimitEvictionSummary) => void>();
      const limiter = createLimiter(createClock(), { maxTrackedKeys: 3, evictionBatch: 1, onEvicted });

      limiter.record('held');
      const held = reserve(limiter, 'held');
      limiter.record('one');
      recordTimes(limiter, 'two', 2);

      limiter.record('new');

      expect(onEvicted).toHaveBeenCalledWith({ evicted: 1, evictedLocked: 0, maxEvictedCount: 1 });
      held.fail();
      limiter.record('held');
      expect(limiter.check('held')).toEqual({ limited: true, retryAfterMs: RULE.lockoutMs });
      recordTimes(limiter, 'one', 2);
      expect(limiter.check('one')).toEqual({ limited: false });
    });

    it('после вытеснения записи fail() учитывает событие заново', () => {
      const onEvicted = vi.fn();
      const limiter = createLimiter(createClock(), { maxTrackedKeys: 2, evictionBatch: 1, onEvicted });
      const { evicted, current } = evictReservedEntry(limiter);
      expect(onEvicted).toHaveBeenCalledTimes(2);

      evicted.fail();

      expect(limiter.check('a')).toEqual({ limited: false });
      current.fail();
      limiter.record('a');
      expect(limiter.check('a')).toEqual({ limited: true, retryAfterMs: RULE.lockoutMs });
    });

    it('после вытеснения записи release() не трогает новую запись по тому же ключу', () => {
      const onEvicted = vi.fn();
      const limiter = createLimiter(createClock(), { maxTrackedKeys: 2, evictionBatch: 1, onEvicted });
      const { evicted } = evictReservedEntry(limiter);
      expect(onEvicted).toHaveBeenCalledTimes(2);

      evicted.release();
      recordTimes(limiter, 'a', RULE.maxEvents - 1);

      expect(limiter.check('a')).toEqual({ limited: true, retryAfterMs: PENDING_RETRY_AFTER_MS });
    });
  });

  describe('переполнение', () => {
    it('сначала удаляет все просроченные записи без onEvicted', () => {
      const clock = createClock();
      const onEvicted = vi.fn();
      const limiter = createLimiter(clock, { maxTrackedKeys: 4, evictionBatch: 2, onEvicted });

      limiter.record('old-1');
      limiter.record('old-2');
      lock(limiter, 'old-locked');
      clock.advance(RULE.windowMs);
      limiter.record('fresh');

      limiter.record('new');

      expect(limiter.size).toBe(2);
      expect(onEvicted).not.toHaveBeenCalled();
      recordTimes(limiter, 'fresh', RULE.maxEvents - 1);
      expect(limiter.check('fresh').limited).toBe(true);
    });

    it('вытесняет незаблокированные по возрастанию count, при равном — старейшие', () => {
      const onEvicted = vi.fn<(summary: RateLimitEvictionSummary) => void>();
      const limiter = createLimiter(createClock(), { maxTrackedKeys: 5, evictionBatch: 2, onEvicted });

      recordTimes(limiter, 'target', RULE.maxEvents - 1);
      limiter.record('junk-1');
      limiter.record('junk-2');
      limiter.record('junk-3');
      recordTimes(limiter, 'counting', RULE.maxEvents - 1);

      limiter.record('new');

      expect(onEvicted).toHaveBeenCalledTimes(1);
      expect(onEvicted).toHaveBeenCalledWith({ evicted: 2, evictedLocked: 0, maxEvictedCount: 1 });
      expect(limiter.size).toBe(4);
      limiter.record('target');
      expect(limiter.check('target').limited).toBe(true);
      recordTimes(limiter, 'junk-3', RULE.maxEvents - 1);
      expect(limiter.check('junk-3').limited).toBe(true);
      recordTimes(limiter, 'junk-1', RULE.maxEvents - 1);
      expect(limiter.check('junk-1')).toEqual({ limited: false });
    });

    it('вытесняет заблокированные последними, по возрастанию срока блокировки', () => {
      const clock = createClock();
      const onEvicted = vi.fn<(summary: RateLimitEvictionSummary) => void>();
      const limiter = createLimiter(clock, { maxTrackedKeys: 4, evictionBatch: 2, onEvicted });

      limiter.record('locked-late');
      lock(limiter, 'locked-early');
      clock.advance(10);
      recordTimes(limiter, 'locked-late', RULE.maxEvents - 1);
      recordTimes(limiter, 'counting', RULE.maxEvents - 1);
      lock(limiter, 'locked-other');

      limiter.record('new');

      expect(onEvicted).toHaveBeenCalledWith({ evicted: 2, evictedLocked: 1, maxEvictedCount: RULE.maxEvents - 1 });
      expect(limiter.size).toBe(3);
      expect(limiter.check('locked-early')).toEqual({ limited: false });
      expect(limiter.check('locked-late').limited).toBe(true);
      expect(limiter.check('locked-other').limited).toBe(true);
    });

    it('освобождает EVICTION_BATCH мест, если просроченная запись одна', () => {
      const clock = createClock();
      const onEvicted = vi.fn<(summary: RateLimitEvictionSummary) => void>();
      const limiter = createLimiter(clock, { onEvicted });

      limiter.record('expired');
      clock.advance(RULE.windowMs);
      for (let index = 1; index < MAX_TRACKED_KEYS; index += 1) {
        limiter.record(`key-${String(index)}`);
      }
      expect(limiter.size).toBe(MAX_TRACKED_KEYS);

      limiter.record('new');

      expect(limiter.size).toBe(MAX_TRACKED_KEYS - EVICTION_BATCH + 1);
      expect(onEvicted).toHaveBeenCalledTimes(1);
      expect(onEvicted).toHaveBeenCalledWith({ evicted: EVICTION_BATCH - 1, evictedLocked: 0, maxEvictedCount: 1 });
    });

    it('не очищает, пока есть свободные места', () => {
      const clock = createClock();
      const onEvicted = vi.fn();
      const limiter = createLimiter(clock, { maxTrackedKeys: 3, evictionBatch: 2, onEvicted });

      limiter.record('a');
      clock.advance(RULE.windowMs);
      limiter.record('b');
      limiter.record('c');

      expect(limiter.size).toBe(3);
      expect(onEvicted).not.toHaveBeenCalled();
    });

    it('не очищает при новом событии существующего ключа', () => {
      const onEvicted = vi.fn();
      const limiter = createLimiter(createClock(), { maxTrackedKeys: 2, evictionBatch: 2, onEvicted });

      limiter.record('a');
      limiter.record('b');
      limiter.record('a');

      expect(limiter.size).toBe(2);
      expect(onEvicted).not.toHaveBeenCalled();
    });
  });
});

describe('toRetryAfterSeconds', () => {
  it('округляет вверх до секунд', () => {
    expect(toRetryAfterSeconds(1001)).toBe(2);
    expect(toRetryAfterSeconds(3000)).toBe(3);
  });

  it('не меньше одной секунды', () => {
    expect(toRetryAfterSeconds(0)).toBe(1);
    expect(toRetryAfterSeconds(1)).toBe(1);
  });
});
