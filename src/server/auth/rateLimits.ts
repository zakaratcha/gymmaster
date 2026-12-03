import type { RateLimitKind } from './authJournal.models.ts';
import { writeAuthJournal } from './authJournal.ts';
import { PROD_RATE_LIMIT_CONFIG, type RateLimitConfig, type RateLimitRule } from './rateLimit.models.ts';
import { RateLimiter } from './rateLimiter.ts';

export type RateLimits = {
  readonly loginAccount: RateLimiter;
  readonly loginAddress: RateLimiter;
  readonly passwordCheck: RateLimiter;
  readonly adminAction: RateLimiter;
};

function createLimiter(rule: RateLimitRule, limit: RateLimitKind): RateLimiter {
  return new RateLimiter(rule, {
    onEvicted: summary => {
      writeAuthJournal({ event: 'rate_limit_overflow', limit, ...summary });
    }
  });
}

function createRateLimits(config: RateLimitConfig): RateLimits {
  return {
    loginAccount: createLimiter(config.loginAccount, 'login_account'),
    loginAddress: createLimiter(config.loginAddress, 'login_address'),
    passwordCheck: createLimiter(config.passwordCheck, 'password_check'),
    adminAction: createLimiter(config.adminAction, 'admin_action')
  };
}

let rateLimits = createRateLimits(PROD_RATE_LIMIT_CONFIG);

export function getRateLimits(): RateLimits {
  return rateLimits;
}

/** Пересоздаёт лимитеры с новой конфигурацией и пустыми счётчиками. */
export function configureRateLimits(config: RateLimitConfig): void {
  rateLimits = createRateLimits(config);
}
