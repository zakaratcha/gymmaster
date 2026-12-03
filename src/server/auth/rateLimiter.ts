import type {
  RateLimitAttempt,
  RateLimitCheck,
  RateLimitEvictionSummary,
  RateLimitReservation,
  RateLimitRule
} from './rateLimit.models.ts';

export const MAX_TRACKED_KEYS = 100_000;
export const EVICTION_BATCH = 1000;
/** Через сколько ждать исхода попыток в обработке: одна проверка пароля. */
export const PENDING_RETRY_AFTER_MS = 1000;

export type RateLimiterOptions = {
  now?(): number;
  onEvicted?(summary: RateLimitEvictionSummary): void;
  /** Ёмкость; переопределяется только в тестах. */
  readonly maxTrackedKeys?: number;
  /** Сколько мест освобождает очистка при переполнении; переопределяется только в тестах. */
  readonly evictionBatch?: number;
};

type RateLimitEntry = {
  /** События текущей серии; `0` — серии нет. */
  count: number;
  /** Резервы попыток в обработке. */
  pending: number;
  windowStart: number;
  lockedUntil?: number;
};

export function toRetryAfterSeconds(retryAfterMs: number): number {
  return Math.max(1, Math.ceil(retryAfterMs / 1000));
}

/**
 * Счётчик событий по ключу: серия от первого события, после `maxEvents` событий — блокировка на `lockoutMs`.
 * Резерв попытки в обработке занимает место до порога, пока исход попытки не известен.
 */
export class RateLimiter {
  private readonly entries = new Map<string, RateLimitEntry>();
  private readonly rule: RateLimitRule;
  private readonly now: () => number;
  private readonly onEvicted: ((summary: RateLimitEvictionSummary) => void) | undefined;
  private readonly maxTrackedKeys: number;
  private readonly evictionBatch: number;

  constructor(rule: RateLimitRule, options: RateLimiterOptions = {}) {
    this.rule = rule;
    this.now = options.now ?? (() => Date.now());
    this.onEvicted = options.onEvicted;
    this.maxTrackedKeys = options.maxTrackedKeys ?? MAX_TRACKED_KEYS;
    this.evictionBatch = options.evictionBatch ?? EVICTION_BATCH;
  }

  get size(): number {
    return this.entries.size;
  }

  check(key: string): RateLimitCheck {
    const entry = this.entries.get(key);
    if (entry === undefined) {
      return { limited: false };
    }

    const now = this.now();
    if (entry.lockedUntil !== undefined) {
      if (entry.lockedUntil > now) {
        return { limited: true, retryAfterMs: entry.lockedUntil - now };
      }

      this.clearCount(key, entry);
    }

    if (this.seriesCount(entry, now) + entry.pending >= this.rule.maxEvents) {
      return { limited: true, retryAfterMs: PENDING_RETRY_AFTER_MS };
    }

    return { limited: false };
  }

  /** Синхронно проверяет лимит и без ограничения резервирует место для попытки в обработке. */
  reserve(key: string): RateLimitReservation {
    const check = this.check(key);
    if (check.limited) {
      return check;
    }

    const entry = this.entries.get(key) ?? this.insert(key, this.now());
    entry.pending += 1;
    return { limited: false, attempt: this.createAttempt(key, entry) };
  }

  record(key: string): void {
    const now = this.now();
    const entry = this.entries.get(key) ?? this.insert(key, now);

    if (entry.lockedUntil !== undefined) {
      if (entry.lockedUntil > now) {
        return;
      }

      entry.lockedUntil = undefined;
      entry.count = 0;
    }

    if (this.seriesCount(entry, now) === 0) {
      entry.count = 0;
      entry.windowStart = now;
    }

    entry.count += 1;
    if (entry.count >= this.rule.maxEvents) {
      entry.count = 0;
      entry.lockedUntil = now + this.rule.lockoutMs;
    }
  }

  /** Обнуляет счёт, серию и блокировку; резервы в обработке сохраняются. */
  reset(key: string): void {
    const entry = this.entries.get(key);
    if (entry !== undefined) {
      this.clearCount(key, entry);
    }
  }

  private createAttempt(key: string, entry: RateLimitEntry): RateLimitAttempt {
    let settled = false;
    const settle = (): boolean => {
      if (settled) {
        return false;
      }

      settled = true;
      if (this.entries.get(key) === entry) {
        entry.pending -= 1;
        return true;
      }

      return false;
    };

    return {
      fail: () => {
        if (settled) {
          return;
        }

        settle();
        this.record(key);
      },
      release: () => {
        if (settle()) {
          this.deleteIfEmpty(key, entry);
        }
      }
    };
  }

  private insert(key: string, now: number): RateLimitEntry {
    this.ensureCapacity(now);
    const entry: RateLimitEntry = { count: 0, pending: 0, windowStart: now };
    this.entries.set(key, entry);
    return entry;
  }

  private clearCount(key: string, entry: RateLimitEntry): void {
    entry.count = 0;
    entry.lockedUntil = undefined;
    this.deleteIfEmpty(key, entry);
  }

  private deleteIfEmpty(key: string, entry: RateLimitEntry): void {
    if (entry.count === 0 && entry.pending === 0 && entry.lockedUntil === undefined) {
      this.entries.delete(key);
    }
  }

  /** События серии, которая ещё идёт; истёкшая серия — `0`. */
  private seriesCount(entry: RateLimitEntry, now: number): number {
    return now - entry.windowStart >= this.rule.windowMs ? 0 : entry.count;
  }

  private isExpired(entry: RateLimitEntry, now: number): boolean {
    if (entry.pending > 0) {
      return false;
    }

    if (entry.lockedUntil !== undefined) {
      return entry.lockedUntil <= now;
    }

    return this.seriesCount(entry, now) === 0;
  }

  private ensureCapacity(now: number): void {
    if (this.entries.size < this.maxTrackedKeys) {
      return;
    }

    for (const [key, entry] of this.entries) {
      if (this.isExpired(entry, now)) {
        this.entries.delete(key);
      }
    }

    const needed = this.evictionBatch - (this.maxTrackedKeys - this.entries.size);
    if (needed > 0) {
      this.evictActive(needed, now);
    }
  }

  /**
   * Вытесняет `needed` непросроченных записей: незаблокированные по возрастанию `count + pending`
   * и возрасту, затем заблокированные.
   */
  private evictActive(needed: number, now: number): void {
    const unlocked = this.pickUnlockedVictims(needed, now);
    const locked = this.pickLockedVictims(needed - unlocked.length);

    let maxEvictedCount = 0;
    for (const key of [...unlocked, ...locked]) {
      const entry = this.entries.get(key);
      maxEvictedCount = Math.max(maxEvictedCount, entry === undefined ? 0 : this.seriesCount(entry, now));
      this.entries.delete(key);
    }

    const evicted = unlocked.length + locked.length;
    if (evicted > 0) {
      this.onEvicted?.({ evicted, evictedLocked: locked.length, maxEvictedCount });
    }
  }

  /** Незаблокированные записи по возрастанию `count + pending` (не больше `maxEvents`), при равном — в порядке вставки. */
  private pickUnlockedVictims(limit: number, now: number): string[] {
    const byWeight = Array.from({ length: this.rule.maxEvents + 1 }, (): string[] => []);
    for (const [key, entry] of this.entries) {
      if (entry.lockedUntil === undefined) {
        const weight = Math.min(this.seriesCount(entry, now) + entry.pending, this.rule.maxEvents);
        byWeight[weight]?.push(key);
      }
    }

    return byWeight.flat().slice(0, limit);
  }

  private pickLockedVictims(limit: number): string[] {
    if (limit <= 0) {
      return [];
    }

    const locked: [string, number][] = [];
    for (const [key, entry] of this.entries) {
      if (entry.lockedUntil !== undefined) {
        locked.push([key, entry.lockedUntil]);
      }
    }

    locked.sort(([, a], [, b]) => a - b);
    return locked.slice(0, limit).map(([key]) => key);
  }
}
