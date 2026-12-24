import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';

import { isPlatformAdmin } from '../../services/trainers/trainers.utils.ts';
import { readCurrentTrainer } from '../auth/authContext.ts';

/** Маршруты только для администратора платформы: без роли — 403 `{"error":"forbidden"}`. */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    return isPlatformAdmin(readCurrentTrainer(context).roles);
  }
}
