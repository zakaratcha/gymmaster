import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { isPlatformAdmin } from '../../services/trainers/trainers.utils.ts';

import '../auth/authContext.ts';

/** Маршруты только для администратора платформы: без роли — 403 `{"error":"forbidden"}`. */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    return isPlatformAdmin(context.switchToHttp().getRequest<Request>().auth?.roles);
  }
}
