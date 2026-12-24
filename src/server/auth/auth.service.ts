import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import type { CurrentTrainerResponse } from '../../services/auth/auth.models.ts';
import type { Trainer } from '../../services/trainers/trainers.models.ts';
import { ForbiddenError, RateLimitedError, ValidationError } from '../common/domainErrors.ts';
import { DatabaseService } from '../db/database.service.ts';
import { trainers } from '../db/schema.ts';
import {
  isValidEmail,
  normalizeEmail,
  toPublicTrainer,
  type ValidatedChangeOwnPasswordInput
} from '../trainers/trainers.mapper.ts';
import { toAccountLimitKey, toLoginFields } from './auth.mapper.ts';
import type { AuthContext } from './authContext.ts';
import type { LoginFailureReason } from './authJournal.models.ts';
import { AuthJournalService } from './authJournal.service.ts';
import { toClientAddressKey } from './clientAddress.utils.ts';
import { hashPassword, verifyPassword } from './password.ts';
import { toRetryAfterSeconds } from './rateLimiter.ts';
import { RateLimitsService } from './rateLimits.service.ts';
import { SessionsService } from './sessions.service.ts';

const INVALID_LOGIN_INPUT_ERROR = 'Проверьте введённые данные';
const LOGIN_FAILED_ERROR = 'Неверный логин или пароль';
const LOGIN_RATE_LIMITED_ERROR = 'Слишком много попыток входа. Повторите через несколько минут';
const WRONG_CURRENT_PASSWORD_ERROR = 'Неверный текущий пароль';
const PASSWORD_CHECK_RATE_LIMITED_ERROR = 'Слишком много попыток смены пароля. Повторите через несколько минут';

/** Исход входа: неудачный вход — результат, а не ошибка; отказ по лимиту — `RateLimitedError`. */
export type LoginOutcome =
  | { readonly ok: true; readonly trainer: Trainer; readonly token: string }
  | { readonly ok: false; readonly error: string };

type LoginVerification =
  | { readonly ok: true; readonly trainer: Trainer; readonly token: string }
  | { readonly ok: false; readonly reason: LoginFailureReason };

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly sessions: SessionsService,
    private readonly rateLimits: RateLimitsService,
    private readonly journal: AuthJournalService
  ) {}

  async login(body: unknown, clientAddress: string): Promise<LoginOutcome> {
    const fields = toLoginFields(body);
    if (fields === undefined) {
      this.journal.write({ event: 'login_failed', reason: 'invalid_input', address: clientAddress });
      return { ok: false, error: INVALID_LOGIN_INPUT_ERROR };
    }

    const email = normalizeEmail(fields.email);
    const { password } = fields;

    if (!isValidEmail(email) || password.length === 0) {
      this.journal.write({
        event: 'login_failed',
        reason: 'invalid_input',
        ...(isValidEmail(email) ? { email } : {}),
        address: clientAddress
      });
      return { ok: false, error: INVALID_LOGIN_INPUT_ERROR };
    }

    const addressKey = toClientAddressKey(clientAddress);
    const accountKey = toAccountLimitKey(email);

    // Резервы берутся синхронно, до первого await: параллельные попытки не обходят порог.
    const addressReservation = this.rateLimits.loginAddress.reserve(addressKey);
    if (addressReservation.limited) {
      throw this.rateLimitedLogin('login_address', email, clientAddress, addressReservation.retryAfterMs);
    }

    const accountReservation = this.rateLimits.loginAccount.reserve(accountKey);
    if (accountReservation.limited) {
      addressReservation.attempt.release();
      throw this.rateLimitedLogin('login_account', email, clientAddress, accountReservation.retryAfterMs);
    }

    const attempts = [addressReservation.attempt, accountReservation.attempt];
    try {
      const verification = await this.verifyLogin(email, password);
      if (verification.ok) {
        for (const attempt of attempts) {
          attempt.release();
        }
        this.rateLimits.loginAccount.reset(accountKey);
        return verification;
      }

      for (const attempt of attempts) {
        attempt.fail();
      }
      this.journal.write({ event: 'login_failed', reason: verification.reason, email, address: clientAddress });
      return { ok: false, error: LOGIN_FAILED_ERROR };
    } finally {
      for (const attempt of attempts) {
        attempt.release();
      }
    }
  }

  /** Токен новой сессии. */
  async changePassword(
    auth: AuthContext,
    input: ValidatedChangeOwnPasswordInput,
    clientAddress: string
  ): Promise<string> {
    // Резерв берётся синхронно, до первого await: параллельные смены не обходят порог.
    const reservation = this.rateLimits.passwordCheck.reserve(auth.trainerId);
    if (reservation.limited) {
      this.journal.write({ event: 'rate_limited', limit: 'password_check', email: auth.email, address: clientAddress });
      throw new RateLimitedError(PASSWORD_CHECK_RATE_LIMITED_ERROR, toRetryAfterSeconds(reservation.retryAfterMs));
    }

    const { attempt } = reservation;
    try {
      const token = await this.replaceOwnPassword(auth, input);
      attempt.release();
      return token;
    } catch (error) {
      // Неудача — только неверный текущий пароль или устаревший хэш; 403 и любое другое исключение снимают резерв.
      if (error instanceof ValidationError) {
        attempt.fail();
      }
      throw error;
    } finally {
      attempt.release();
    }
  }

  async logout(token: string | undefined): Promise<void> {
    if (token !== undefined) {
      await this.sessions.remove(token);
    }
  }

  findCurrent(auth: AuthContext): CurrentTrainerResponse {
    return {
      trainer: {
        id: auth.trainerId,
        email: auth.email,
        status: auth.status,
        roles: auth.roles
      }
    };
  }

  private rateLimitedLogin(
    limit: 'login_address' | 'login_account',
    email: string,
    clientAddress: string,
    retryAfterMs: number
  ): RateLimitedError {
    this.journal.write({ event: 'rate_limited', limit, email, address: clientAddress });
    return new RateLimitedError(LOGIN_RATE_LIMITED_ERROR, toRetryAfterSeconds(retryAfterMs));
  }

  private async verifyLogin(email: string, password: string): Promise<LoginVerification> {
    await this.sessions.removeExpired();

    const rows = await this.database.db.select().from(trainers).where(eq(trainers.email, email)).limit(1);

    const row = rows[0];
    if (row === undefined) {
      return { ok: false, reason: 'unknown_account' };
    }

    if (row.status !== 'active') {
      return { ok: false, reason: 'blocked_account' };
    }

    const passwordHash = row.password;
    const passwordOk = await verifyPassword(password, passwordHash);
    if (!passwordOk) {
      return { ok: false, reason: 'wrong_password' };
    }

    await this.sessions.removeExpired();
    const token = this.sessions.issue(row.id, passwordHash);
    if (token === undefined) {
      return { ok: false, reason: 'wrong_password' };
    }

    return { ok: true, trainer: toPublicTrainer(row), token };
  }

  private async replaceOwnPassword(auth: AuthContext, input: ValidatedChangeOwnPasswordInput): Promise<string> {
    const rows = await this.database.db.select().from(trainers).where(eq(trainers.id, auth.trainerId)).limit(1);
    const row = rows[0];
    if (row === undefined) {
      throw new ForbiddenError();
    }

    const passwordOk = await verifyPassword(input.currentPassword, row.password);
    if (!passwordOk) {
      throw new ValidationError(WRONG_CURRENT_PASSWORD_ERROR);
    }

    const newHash = await hashPassword(input.newPassword);
    const replaced = this.sessions.replacePasswordAndIssue(row.id, row.password, newHash);
    if (!replaced.ok) {
      throw replaced.reason === 'stale' ? new ValidationError(WRONG_CURRENT_PASSWORD_ERROR) : new ForbiddenError();
    }

    return replaced.token;
  }
}
