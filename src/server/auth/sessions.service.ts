import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, lt } from 'drizzle-orm';

import { DatabaseService } from '../db/database.service.ts';
import { sessions, type TrainerRow, trainers } from '../db/schema.ts';
import { AUTH_SETTINGS, type AuthSettings } from './authSettings.models.ts';
import { sessionTtlMs } from './authSettings.utils.ts';

function nowIso(): string {
  return new Date().toISOString();
}

function newSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export type ReplacePasswordResult =
  | { readonly ok: true; readonly token: string }
  | { readonly ok: false; readonly reason: 'stale' | 'not-issued' };

class SessionNotIssuedError extends Error {}

/** Сессии тренеров: одна активная сессия на учётку, срок — из настроек входа. */
@Injectable()
export class SessionsService {
  constructor(
    private readonly database: DatabaseService,
    @Inject(AUTH_SETTINGS) private readonly settings: AuthSettings
  ) {}

  private sessionExpiresAt(): string {
    return new Date(Date.now() + sessionTtlMs(this.settings)).toISOString();
  }

  async removeExpired(): Promise<void> {
    await this.database.db.delete(sessions).where(lt(sessions.expiresAt, nowIso()));
  }

  /**
   * Новая сессия вместо прежних, если учётка активна и пароль не сменился; иначе `undefined`.
   * Синхронная транзакция: работает и внутри транзакции `replacePasswordAndIssue`.
   */
  issue(trainerId: string, expectedPasswordHash: string): string | undefined {
    const { db } = this.database;

    return this.database.sqlite.transaction(() => {
      const current = db.select().from(trainers).where(eq(trainers.id, trainerId)).get();
      if (current === undefined || current.status !== 'active' || current.password !== expectedPasswordHash) {
        return;
      }

      const token = newSessionToken();
      db.delete(sessions).where(eq(sessions.trainerId, trainerId)).run();
      db.insert(sessions)
        .values({
          id: token,
          trainerId,
          expiresAt: this.sessionExpiresAt(),
          createdAt: nowIso()
        })
        .run();
      return token;
    })();
  }

  /** Замена пароля и выдача новой сессии одной транзакцией: без сессии пароль не меняется. */
  replacePasswordAndIssue(trainerId: string, expectedHash: string, newHash: string): ReplacePasswordResult {
    const { db } = this.database;

    try {
      return this.database.sqlite.transaction((): ReplacePasswordResult => {
        const updated = db
          .update(trainers)
          .set({ password: newHash, updatedAt: nowIso() })
          .where(and(eq(trainers.id, trainerId), eq(trainers.password, expectedHash)))
          .run();
        if (updated.changes === 0) {
          return { ok: false, reason: 'stale' };
        }

        const token = this.issue(trainerId, newHash);
        if (token === undefined) {
          throw new SessionNotIssuedError();
        }

        return { ok: true, token };
      })();
    } catch (error) {
      if (error instanceof SessionNotIssuedError) {
        return { ok: false, reason: 'not-issued' };
      }

      throw error;
    }
  }

  async remove(token: string): Promise<void> {
    await this.database.db.delete(sessions).where(eq(sessions.id, token));
  }

  /** Учётка по действующей сессии; сессия заблокированной учётки удаляется. */
  async findTrainer(token: string): Promise<TrainerRow | undefined> {
    const now = nowIso();

    const rows = await this.database.db
      .select({
        id: trainers.id,
        email: trainers.email,
        password: trainers.password,
        status: trainers.status,
        admin: trainers.admin,
        createdAt: trainers.createdAt,
        updatedAt: trainers.updatedAt
      })
      .from(sessions)
      .innerJoin(trainers, eq(sessions.trainerId, trainers.id))
      .where(and(eq(sessions.id, token), gt(sessions.expiresAt, now)))
      .limit(1);

    const row = rows[0];
    if (row === undefined) {
      return undefined;
    }

    if (row.status !== 'active') {
      await this.remove(token);
      return undefined;
    }

    return row;
  }
}
