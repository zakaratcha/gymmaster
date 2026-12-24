import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { toAuthContext } from './auth.mapper.ts';
import { writeCurrentTrainer } from './authContext.ts';
import { IS_PUBLIC_KEY } from './public.decorator.ts';
import { readSessionToken } from './sessionCookie.ts';
import { SessionsService } from './sessions.service.ts';

/** Глобальная проверка входа: без сессии тренера — 403 `{"error":"forbidden"}`, кроме маршрутов с `@Public()`. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const publicRoute = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (publicRoute === true) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    const token = readSessionToken(req);
    if (token === undefined) {
      return false;
    }

    const trainer = await this.sessions.findTrainer(token);
    if (trainer === undefined) {
      return false;
    }

    writeCurrentTrainer(context, toAuthContext(trainer));
    return true;
  }
}
