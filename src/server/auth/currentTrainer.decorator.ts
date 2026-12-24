import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import { type AuthContext, readCurrentTrainer } from './authContext.ts';

/** Вошедший тренер: `AuthContext`, который поставил `AuthGuard`. */
export const CurrentTrainer = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthContext => readCurrentTrainer(context)
);
