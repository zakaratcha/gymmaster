import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

import type { AuthContext } from './authContext.ts';

/** Вошедший тренер: `AuthContext`, который поставил `AuthGuard`. */
export const CurrentTrainer = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthContext | undefined =>
    context.switchToHttp().getRequest<Request>().auth
);
