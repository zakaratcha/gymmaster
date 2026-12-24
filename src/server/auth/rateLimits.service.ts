import { Inject, Injectable } from '@nestjs/common';

import type { RateLimitKind } from './authJournal.models.ts';
import { AuthJournalService } from './authJournal.service.ts';
import { AUTH_SETTINGS, type AuthSettings } from './authSettings.models.ts';
import type { RateLimitRule } from './rateLimit.models.ts';
import { RateLimiter } from './rateLimiter.ts';

/** Лимиты попыток приложения: один экземпляр на приложение, новый экземпляр — пустые счётчики. */
@Injectable()
export class RateLimitsService {
  readonly loginAccount: RateLimiter;
  readonly loginAddress: RateLimiter;
  readonly passwordCheck: RateLimiter;
  readonly adminAction: RateLimiter;

  constructor(
    @Inject(AUTH_SETTINGS) settings: AuthSettings,
    private readonly journal: AuthJournalService
  ) {
    const config = settings.rateLimits;
    this.loginAccount = this.createLimiter(config.loginAccount, 'login_account');
    this.loginAddress = this.createLimiter(config.loginAddress, 'login_address');
    this.passwordCheck = this.createLimiter(config.passwordCheck, 'password_check');
    this.adminAction = this.createLimiter(config.adminAction, 'admin_action');
  }

  private createLimiter(rule: RateLimitRule, limit: RateLimitKind): RateLimiter {
    return new RateLimiter(rule, {
      onEvicted: summary => {
        this.journal.write({ event: 'rate_limit_overflow', limit, ...summary });
      }
    });
  }
}
