import { Body, Controller, Get, HttpCode, Inject, Post, Put, Res } from '@nestjs/common';
import type { Response } from 'express';

import type { AuthResult, CurrentTrainerResponse } from '../../services/auth/auth.models.ts';
import { validatorSchema } from '../common/validatorSchema.ts';
import { validateChangeOwnPasswordInput, type ValidatedChangeOwnPasswordInput } from '../trainers/trainers.mapper.ts';
import { AuthService } from './auth.service.ts';
import type { AuthContext } from './authContext.ts';
import { AUTH_SETTINGS, type AuthSettings } from './authSettings.models.ts';
import { ClientAddress } from './clientAddress.decorator.ts';
import { CurrentTrainer } from './currentTrainer.decorator.ts';
import { Public } from './public.decorator.ts';
import { clearSessionCookie, setSessionCookie } from './sessionCookie.ts';
import { SessionToken } from './sessionToken.decorator.ts';

/**
 * Вход, выход, текущий пользователь и смена своего пароля. Cookie сессии — часть ответа, поэтому её ставит и снимает
 * контроллер через `@Res({ passthrough: true })` и помощники `sessionCookie.ts`; тело и статус отправляет Nest.
 */
@Controller()
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    @Inject(AUTH_SETTINGS) private readonly settings: AuthSettings
  ) {}

  // Без `schema`: поля проверяет вход — отказ отвечает 200 `{ ok: false }` и пишет строку журнала, а не 400.
  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @ClientAddress() address: string,
    @Res({ passthrough: true }) res: Response
  ): Promise<AuthResult> {
    const outcome = await this.authService.login(body, address);
    if (outcome.ok) {
      setSessionCookie(res, outcome.token, this.settings);
      return { ok: true, trainer: outcome.trainer };
    }

    return outcome;
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@SessionToken() token: string | undefined, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.authService.logout(token);
    clearSessionCookie(res, this.settings);
  }

  @Get('current-user')
  findCurrent(@CurrentTrainer() trainer: AuthContext): CurrentTrainerResponse {
    return this.authService.findCurrent(trainer);
  }

  @Put('current-user/password')
  @HttpCode(204)
  async changePassword(
    @CurrentTrainer() trainer: AuthContext,
    @Body({ schema: validatorSchema(validateChangeOwnPasswordInput) }) input: ValidatedChangeOwnPasswordInput,
    @ClientAddress() address: string,
    @Res({ passthrough: true }) res: Response
  ): Promise<void> {
    const token = await this.authService.changePassword(trainer, input, address);
    setSessionCookie(res, token, this.settings);
  }
}
