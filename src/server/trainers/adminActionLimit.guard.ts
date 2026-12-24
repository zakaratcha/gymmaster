import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { readCurrentTrainer } from '../auth/authContext.ts';
import { AuthJournalService } from '../auth/authJournal.service.ts';
import { readClientAddress } from '../auth/clientAddress.decorator.ts';
import { toRetryAfterSeconds } from '../auth/rateLimiter.ts';
import { RateLimitsService } from '../auth/rateLimits.service.ts';
import { RateLimitedError } from '../common/domainErrors.ts';

const ADMIN_ACTION_RATE_LIMITED_ERROR = 'Слишком много действий администратора. Повторите через несколько минут';

/** Учитывает каждый запрос действия администратора; после серии отклоняет действия ответом 429. */
@Injectable()
export class AdminActionLimitGuard implements CanActivate {
  constructor(
    private readonly rateLimits: RateLimitsService,
    private readonly journal: AuthJournalService
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const auth = readCurrentTrainer(context);
    const adminAction = this.rateLimits.adminAction;
    const limit = adminAction.check(auth.trainerId);

    if (limit.limited) {
      this.journal.write({
        event: 'rate_limited',
        limit: 'admin_action',
        email: auth.email,
        address: readClientAddress(req)
      });
      throw new RateLimitedError(ADMIN_ACTION_RATE_LIMITED_ERROR, toRetryAfterSeconds(limit.retryAfterMs));
    }

    adminAction.record(auth.trainerId);
    return true;
  }
}
