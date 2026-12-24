import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

import { readSessionToken } from './sessionCookie.ts';

/** Токен сессии из cookie запроса; нет cookie — `undefined`. */
export const SessionToken = createParamDecorator((_data: unknown, context: ExecutionContext): string | undefined =>
  readSessionToken(context.switchToHttp().getRequest<Request>())
);
