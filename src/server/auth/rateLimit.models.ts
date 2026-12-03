export type RateLimitRule = {
  readonly maxEvents: number;
  readonly windowMs: number;
  readonly lockoutMs: number;
};

export type RateLimitConfig = {
  readonly loginAccount: RateLimitRule;
  readonly loginAddress: RateLimitRule;
  readonly passwordCheck: RateLimitRule;
  readonly adminAction: RateLimitRule;
};

export type RateLimitCheck = { readonly limited: false } | { readonly limited: true; readonly retryAfterMs: number };

/** Резерв попытки в обработке; срабатывает только первый вызов `fail()` или `release()`. */
export type RateLimitAttempt = {
  /** Попытка неудачна: резерв снимается, событие учитывается. */
  fail(): void;
  /** Попытка завершилась без неудачи: резерв снимается без события. */
  release(): void;
};

export type RateLimitReservation =
  | { readonly limited: false; readonly attempt: RateLimitAttempt }
  | { readonly limited: true; readonly retryAfterMs: number };

export type RateLimitEvictionSummary = {
  readonly evicted: number;
  readonly evictedLocked: number;
  readonly maxEvictedCount: number;
};

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

export const PROD_RATE_LIMIT_CONFIG: RateLimitConfig = {
  loginAccount: { maxEvents: 10, windowMs: 15 * MINUTE_MS, lockoutMs: 15 * MINUTE_MS },
  loginAddress: { maxEvents: 30, windowMs: 15 * MINUTE_MS, lockoutMs: 15 * MINUTE_MS },
  passwordCheck: { maxEvents: 5, windowMs: 15 * MINUTE_MS, lockoutMs: 15 * MINUTE_MS },
  adminAction: { maxEvents: 30, windowMs: 15 * MINUTE_MS, lockoutMs: 15 * MINUTE_MS }
};

export const DEV_RATE_LIMIT_CONFIG: RateLimitConfig = {
  loginAccount: { maxEvents: 10, windowMs: 30 * SECOND_MS, lockoutMs: 3 * SECOND_MS },
  loginAddress: { maxEvents: 30, windowMs: 30 * SECOND_MS, lockoutMs: 3 * SECOND_MS },
  passwordCheck: { maxEvents: 5, windowMs: 30 * SECOND_MS, lockoutMs: 3 * SECOND_MS },
  adminAction: { maxEvents: 30, windowMs: 5 * SECOND_MS, lockoutMs: 3 * SECOND_MS }
};
