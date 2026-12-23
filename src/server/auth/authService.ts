import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Request, Response } from 'express';

import type { AuthResult, CurrentTrainerResponse } from '../../services/auth/auth.models.ts';
import { getDb } from '../db/client.ts';
import { type TrainerRow, trainers } from '../db/schema.ts';
import {
  isValidEmail,
  normalizeEmail,
  toPublicTrainer,
  trainerRoles,
  type ValidatedChangeOwnPasswordInput
} from '../trainers/trainers.mapper.ts';
import type { AuthContext } from './authContext.ts';
import type { LoginFailureReason } from './authJournal.models.ts';
import { writeAuthJournal } from './authJournal.ts';
import { toClientAddressKey } from './clientAddress.utils.ts';
import { SESSION_COOKIE } from './constants.ts';
import { hashPassword, verifyPassword } from './password.ts';
import { toRetryAfterSeconds } from './rateLimiter.ts';
import { getRateLimits } from './rateLimits.ts';
import {
  cleanupExpiredSessions,
  clearSessionCookie,
  createSession,
  deleteSessionByToken,
  replacePasswordAndIssueSession,
  setSessionCookie
} from './sessionStore.ts';

import './authContext.ts';

export const INVALID_LOGIN_INPUT_ERROR = 'Проверьте введённые данные';
const LOGIN_FAILED_ERROR = 'Неверный логин или пароль';
const LOGIN_RATE_LIMITED_ERROR = 'Слишком много попыток входа. Повторите через несколько минут';

export type LoginResult =
  | AuthResult
  | { readonly ok: false; readonly error: string; readonly retryAfterSeconds: number };

function accountLimitKey(email: string): string {
  return createHash('sha256').update(email).digest('hex');
}

function rejectRateLimitedLogin(
  limit: 'login_address' | 'login_account',
  email: string,
  clientAddress: string,
  retryAfterMs: number
): LoginResult {
  writeAuthJournal({ event: 'rate_limited', limit, email, address: clientAddress });
  return { ok: false, error: LOGIN_RATE_LIMITED_ERROR, retryAfterSeconds: toRetryAfterSeconds(retryAfterMs) };
}

export async function login(
  emailRaw: string,
  password: string,
  clientAddress: string,
  res: Response
): Promise<LoginResult> {
  const email = normalizeEmail(emailRaw);

  if (!isValidEmail(email) || password.length === 0) {
    writeAuthJournal({
      event: 'login_failed',
      reason: 'invalid_input',
      ...(isValidEmail(email) ? { email } : {}),
      address: clientAddress
    });
    return { ok: false, error: INVALID_LOGIN_INPUT_ERROR };
  }

  const limits = getRateLimits();
  const addressKey = toClientAddressKey(clientAddress);
  const accountKey = accountLimitKey(email);

  // Резервы берутся синхронно, до первого await: параллельные попытки не обходят порог.
  const addressReservation = limits.loginAddress.reserve(addressKey);
  if (addressReservation.limited) {
    return rejectRateLimitedLogin('login_address', email, clientAddress, addressReservation.retryAfterMs);
  }

  const accountReservation = limits.loginAccount.reserve(accountKey);
  if (accountReservation.limited) {
    addressReservation.attempt.release();
    return rejectRateLimitedLogin('login_account', email, clientAddress, accountReservation.retryAfterMs);
  }

  const attempts = [addressReservation.attempt, accountReservation.attempt];
  try {
    const verification = await verifyLogin(email, password, res);
    if (verification.ok) {
      for (const attempt of attempts) {
        attempt.release();
      }
      limits.loginAccount.reset(accountKey);
      return verification;
    }

    for (const attempt of attempts) {
      attempt.fail();
    }
    writeAuthJournal({ event: 'login_failed', reason: verification.reason, email, address: clientAddress });
    return { ok: false, error: LOGIN_FAILED_ERROR };
  } finally {
    for (const attempt of attempts) {
      attempt.release();
    }
  }
}

type LoginVerification =
  | (AuthResult & { readonly ok: true })
  | { readonly ok: false; readonly reason: LoginFailureReason };

async function verifyLogin(email: string, password: string, res: Response): Promise<LoginVerification> {
  await cleanupExpiredSessions();

  const db = getDb();
  const rows = await db.select().from(trainers).where(eq(trainers.email, email)).limit(1);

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

  const issued = await createSession(row.id, passwordHash, res);
  if (!issued) {
    return { ok: false, reason: 'wrong_password' };
  }

  return { ok: true, trainer: toPublicTrainer(row) };
}

const WRONG_CURRENT_PASSWORD_ERROR = 'Неверный текущий пароль';
const PASSWORD_CHECK_RATE_LIMITED_ERROR = 'Слишком много попыток смены пароля. Повторите через несколько минут';

export type ChangeOwnPasswordResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly status: 400; readonly error: string }
  | { readonly ok: false; readonly status: 403 }
  | { readonly ok: false; readonly status: 429; readonly error: string; readonly retryAfterSeconds: number };

export async function changeOwnPassword(
  auth: AuthContext,
  input: ValidatedChangeOwnPasswordInput,
  clientAddress: string,
  res: Response
): Promise<ChangeOwnPasswordResult> {
  // Резерв берётся синхронно, до первого await: параллельные смены не обходят порог.
  const reservation = getRateLimits().passwordCheck.reserve(auth.trainerId);
  if (reservation.limited) {
    writeAuthJournal({ event: 'rate_limited', limit: 'password_check', email: auth.email, address: clientAddress });
    return {
      ok: false,
      status: 429,
      error: PASSWORD_CHECK_RATE_LIMITED_ERROR,
      retryAfterSeconds: toRetryAfterSeconds(reservation.retryAfterMs)
    };
  }

  const { attempt } = reservation;
  try {
    const result = await replaceOwnPassword(auth, input, res);
    if (!result.ok && result.status === 400) {
      attempt.fail();
    } else {
      attempt.release();
    }
    return result;
  } finally {
    attempt.release();
  }
}

async function replaceOwnPassword(
  auth: AuthContext,
  input: ValidatedChangeOwnPasswordInput,
  res: Response
): Promise<ChangeOwnPasswordResult> {
  const rows = await getDb().select().from(trainers).where(eq(trainers.id, auth.trainerId)).limit(1);
  const row = rows[0];
  if (row === undefined) {
    return { ok: false, status: 403 };
  }

  const passwordOk = await verifyPassword(input.currentPassword, row.password);
  if (!passwordOk) {
    return { ok: false, status: 400, error: WRONG_CURRENT_PASSWORD_ERROR };
  }

  const newHash = await hashPassword(input.newPassword);
  const replaced = replacePasswordAndIssueSession(row.id, row.password, newHash);
  if (!replaced.ok) {
    return replaced.reason === 'stale'
      ? { ok: false, status: 400, error: WRONG_CURRENT_PASSWORD_ERROR }
      : { ok: false, status: 403 };
  }

  setSessionCookie(res, replaced.token);
  return { ok: true };
}

export async function logout(sessionToken: string | undefined, res: Response): Promise<void> {
  if (sessionToken !== undefined) {
    await deleteSessionByToken(sessionToken);
  }
  clearSessionCookie(res);
}

export function getCurrentTrainer(auth: AuthContext): CurrentTrainerResponse {
  return {
    trainer: {
      id: auth.trainerId,
      email: auth.email,
      status: auth.status,
      roles: auth.roles
    }
  };
}

export function authContextFromTrainerRow(row: TrainerRow): AuthContext {
  return {
    trainerId: row.id,
    email: row.email,
    status: row.status,
    roles: trainerRoles(row)
  };
}

export function readClientAddress(req: Request): string {
  return req.ip ?? 'unknown';
}

export function readSessionToken(req: Request): string | undefined {
  for (const [name, value] of Object.entries(req.cookies)) {
    if (name === SESSION_COOKIE && typeof value === 'string') {
      return value;
    }
  }

  return undefined;
}
