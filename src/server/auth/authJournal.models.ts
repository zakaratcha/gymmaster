import type { RateLimitEvictionSummary } from './rateLimit.models.ts';

export type LoginFailureReason = 'invalid_input' | 'unknown_account' | 'blocked_account' | 'wrong_password';

export type RateLimitKind = 'login_address' | 'login_account' | 'password_check' | 'admin_action';

export type AuthJournalEntry =
  | {
      readonly event: 'login_failed';
      readonly reason: LoginFailureReason;
      readonly email?: string;
      readonly address: string;
    }
  | {
      readonly event: 'rate_limited';
      readonly limit: RateLimitKind;
      readonly email?: string;
      readonly address: string;
    }
  | ({ readonly event: 'rate_limit_overflow'; readonly limit: RateLimitKind } & RateLimitEvictionSummary);

export type AuthJournalConfig = {
  readonly filePath?: string;
};

export const AUTH_JOURNAL_PREFIX = 'auth-journal ';
