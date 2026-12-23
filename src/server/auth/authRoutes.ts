import express, { type Router } from 'express';

import type { AuthResult } from '../../services/auth/auth.models.ts';
import { requireAuth } from '../middleware/requireAuth.ts';
import { validateChangeOwnPasswordInput } from '../trainers/trainers.mapper.ts';
import { writeAuthJournal } from './authJournal.ts';
import {
  changeOwnPassword,
  getCurrentTrainer,
  INVALID_LOGIN_INPUT_ERROR,
  login,
  logout,
  readClientAddress,
  readSessionToken
} from './authService.ts';

import './authContext.ts';

export const CHANGE_PASSWORD_PATH = '/current-user/password';

export const authRouter: Router = express.Router();

authRouter.post('/login', async (req, res) => {
  // Без тела, с битым JSON или с телом не-объектом — как пустой объект: некорректный ввод, а не 500.
  const body: { email?: unknown; password?: unknown } =
    typeof req.body === 'object' && req.body !== null ? (req.body as { email?: unknown; password?: unknown }) : {};
  const clientAddress = readClientAddress(req);

  if (typeof body.email !== 'string' || typeof body.password !== 'string') {
    writeAuthJournal({ event: 'login_failed', reason: 'invalid_input', address: clientAddress });
    const result: AuthResult = { ok: false, error: INVALID_LOGIN_INPUT_ERROR };
    res.json(result);
    return;
  }

  const result = await login(body.email, body.password, clientAddress, res);
  if ('retryAfterSeconds' in result) {
    const limited: AuthResult = { ok: false, error: result.error };
    res.status(429).set('Retry-After', String(result.retryAfterSeconds)).json(limited);
    return;
  }

  res.json(result);
});

authRouter.post('/logout', async (req, res) => {
  await logout(readSessionToken(req), res);
  res.status(204).end();
});

authRouter.get('/current-user', requireAuth, (req, res) => {
  res.json(getCurrentTrainer(req.auth!));
});

authRouter.put(CHANGE_PASSWORD_PATH, requireAuth, async (req, res) => {
  const validation = validateChangeOwnPasswordInput(req.body);
  if (!validation.ok) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const result = await changeOwnPassword(req.auth!, validation.value, readClientAddress(req), res);
  if (!result.ok) {
    if (result.status === 403) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }

    if (result.status === 429) {
      res.status(429).set('Retry-After', String(result.retryAfterSeconds)).json({ error: result.error });
      return;
    }

    res.status(400).json({ error: result.error });
    return;
  }

  res.status(204).end();
});
