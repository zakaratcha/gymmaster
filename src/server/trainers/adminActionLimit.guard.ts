import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { writeAuthJournal } from '../auth/authJournal.ts';
import { readClientAddress } from '../auth/authService.ts';
import { toRetryAfterSeconds } from '../auth/rateLimiter.ts';
import { getRateLimits } from '../auth/rateLimits.ts';
import { RateLimitedError } from '../common/domainErrors.ts';

import '../auth/authContext.ts';

const ADMIN_ACTION_RATE_LIMITED_ERROR = 'Слишком много действий администратора. Повторите через несколько минут';

/** Учитывает каждый запрос действия администратора; после серии отклоняет действия ответом 429. */
@Injectable()
export class AdminActionLimitGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const auth = req.auth!;
    // Лимитеры — при каждом запросе, а не в конструкторе: `configureRateLimits` пересоздаёт их, dev-сервер и тесты
    // меняют конфигурацию после загрузки модулей.
    const adminAction = getRateLimits().adminAction;
    const limit = adminAction.check(auth.trainerId);

    if (limit.limited) {
      writeAuthJournal({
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
