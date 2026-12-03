import type { NextFunction, Request, Response } from 'express';

import { writeAuthJournal } from '../auth/authJournal.ts';
import { readClientAddress } from '../auth/authService.ts';
import { toRetryAfterSeconds } from '../auth/rateLimiter.ts';
import { getRateLimits } from '../auth/rateLimits.ts';

import '../auth/authContext.ts';

const ADMIN_ACTION_RATE_LIMITED_ERROR = 'Слишком много действий администратора. Повторите через несколько минут';

/** Учитывает каждый запрос действия администратора; после серии отклоняет действия ответом 429. */
export function limitAdminAction(req: Request, res: Response, next: NextFunction): void {
  const auth = req.auth!;
  const adminAction = getRateLimits().adminAction;
  const limit = adminAction.check(auth.trainerId);

  if (limit.limited) {
    writeAuthJournal({
      event: 'rate_limited',
      limit: 'admin_action',
      email: auth.email,
      address: readClientAddress(req)
    });
    res
      .status(429)
      .set('Retry-After', String(toRetryAfterSeconds(limit.retryAfterMs)))
      .json({ error: ADMIN_ACTION_RATE_LIMITED_ERROR });
    return;
  }

  adminAction.record(auth.trainerId);
  next();
}
