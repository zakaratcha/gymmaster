import type { CookieOptions, Request, Response } from 'express';

import type { AuthSettings } from './authSettings.models.ts';
import { sessionTtlMs } from './authSettings.utils.ts';

import './authContext.ts';

export const SESSION_COOKIE = 'gm_session';

/** Атрибуты cookie сессии задаются только здесь: установка и снятие должны совпадать. */
function sessionCookieOptions(settings: AuthSettings): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: settings.cookieSecure, path: '/' };
}

export function readSessionToken(req: Request): string | undefined {
  for (const [name, value] of Object.entries(req.cookies)) {
    if (name === SESSION_COOKIE && typeof value === 'string') {
      return value;
    }
  }

  return undefined;
}

export function setSessionCookie(res: Response, token: string, settings: AuthSettings): void {
  res.cookie(SESSION_COOKIE, token, { ...sessionCookieOptions(settings), maxAge: sessionTtlMs(settings) });
}

export function clearSessionCookie(res: Response, settings: AuthSettings): void {
  res.clearCookie(SESSION_COOKIE, sessionCookieOptions(settings));
}
