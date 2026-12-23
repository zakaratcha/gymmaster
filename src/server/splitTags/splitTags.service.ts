import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import type { SplitTagsResponse, SplitTagUsageResponse } from '../../services/splitTags/splitTags.models.ts';
import { toSplitTagKey } from '../../services/splitTags/splitTags.utils.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { NotFoundError } from '../common/domainErrors.ts';
import { DatabaseService } from '../db/database.service.ts';
import { clients, clientSplitTags, plannedWorkouts, workoutSessions } from '../db/schema.ts';
import type { ValidatedAddSplitTagInput, ValidatedRenameSplitTagInput } from './splitTags.mapper.ts';

type SplitTagRow = {
  readonly id: string;
  readonly tag: string;
};

type TaggedRowIds = {
  readonly planIds: readonly string[];
  readonly workoutSessionIds: readonly string[];
};

@Injectable()
export class SplitTagsService {
  constructor(private readonly database: DatabaseService) {}

  async findAll(trainer: AuthContext, clientId: string): Promise<SplitTagsResponse> {
    await this.assertClientExists(trainer, clientId);

    return await this.readSplitTags(trainer, clientId);
  }

  async add(trainer: AuthContext, clientId: string, input: ValidatedAddSplitTagInput): Promise<SplitTagsResponse> {
    await this.assertClientExists(trainer, clientId);

    const now = new Date().toISOString();
    this.database.sqlite.transaction(() => {
      this.ensure(trainer.trainerId, clientId, input.tag, now);
    })();

    return await this.readSplitTags(trainer, clientId);
  }

  async rename(
    trainer: AuthContext,
    clientId: string,
    tag: string,
    input: ValidatedRenameSplitTagInput
  ): Promise<SplitTagsResponse> {
    await this.assertClientExists(trainer, clientId);

    this.database.sqlite.transaction(() => {
      const db = this.database.db;
      const tagKey = toSplitTagKey(tag);
      const source = this.findSplitTagRow(trainer.trainerId, clientId, tagKey);
      if (source === undefined) {
        throw new NotFoundError();
      }

      const newTag = input.tag;
      const newKey = toSplitTagKey(newTag);
      const target = newKey === tagKey ? undefined : this.findSplitTagRow(trainer.trainerId, clientId, newKey);
      let resultTag = newTag;
      if (target === undefined) {
        db.update(clientSplitTags)
          .set({ tag: newTag, tagKey: newKey })
          .where(and(eq(clientSplitTags.id, source.id), eq(clientSplitTags.trainerId, trainer.trainerId)))
          .run();
      } else {
        db.delete(clientSplitTags)
          .where(and(eq(clientSplitTags.id, source.id), eq(clientSplitTags.trainerId, trainer.trainerId)))
          .run();
        resultTag = target.tag;
      }

      const { planIds, workoutSessionIds } = this.selectTaggedRowIds(trainer.trainerId, clientId, tagKey);
      const now = new Date().toISOString();
      if (planIds.length > 0) {
        db.update(plannedWorkouts)
          .set({ splitTag: resultTag, updatedAt: now })
          .where(and(inArray(plannedWorkouts.id, [...planIds]), eq(plannedWorkouts.trainerId, trainer.trainerId)))
          .run();
      }
      if (workoutSessionIds.length > 0) {
        db.update(workoutSessions)
          .set({ splitTag: resultTag, updatedAt: now })
          .where(
            and(inArray(workoutSessions.id, [...workoutSessionIds]), eq(workoutSessions.trainerId, trainer.trainerId))
          )
          .run();
      }
    })();

    return await this.readSplitTags(trainer, clientId);
  }

  async remove(trainer: AuthContext, clientId: string, tag: string): Promise<SplitTagsResponse> {
    await this.assertClientExists(trainer, clientId);

    const deleted = this.database.db
      .delete(clientSplitTags)
      .where(
        and(
          eq(clientSplitTags.trainerId, trainer.trainerId),
          eq(clientSplitTags.clientId, clientId),
          eq(clientSplitTags.tagKey, toSplitTagKey(tag))
        )
      )
      .run();
    if (deleted.changes === 0) {
      throw new NotFoundError();
    }

    return await this.readSplitTags(trainer, clientId);
  }

  async findUsage(trainer: AuthContext, clientId: string, tag: string): Promise<SplitTagUsageResponse> {
    await this.assertClientExists(trainer, clientId);

    const tagKey = toSplitTagKey(tag);
    if (this.findSplitTagRow(trainer.trainerId, clientId, tagKey) === undefined) {
      throw new NotFoundError();
    }

    const { planIds, workoutSessionIds } = this.selectTaggedRowIds(trainer.trainerId, clientId, tagKey);
    return { planCount: planIds.length, workoutSessionCount: workoutSessionIds.length };
  }

  /**
   * Добавляет тег в пул клиента, если в пуле нет того же тега в другом регистре,
   * и возвращает написание из пула. Синхронный: вызывается внутри транзакций плана и тренировки.
   */
  ensure(trainerId: string, clientId: string, tag: string, now: string): string {
    const db = this.database.db;
    const value = tag.trim();
    const tagKey = toSplitTagKey(value);

    db.insert(clientSplitTags)
      .values({ id: randomUUID(), trainerId, clientId, tag: value, tagKey, createdAt: now })
      .onConflictDoNothing({ target: [clientSplitTags.clientId, clientSplitTags.tagKey] })
      .run();

    const row = db
      .select({ tag: clientSplitTags.tag })
      .from(clientSplitTags)
      .where(
        and(
          eq(clientSplitTags.trainerId, trainerId),
          eq(clientSplitTags.clientId, clientId),
          eq(clientSplitTags.tagKey, tagKey)
        )
      )
      .get();
    if (row === undefined) {
      throw new Error('Failed to ensure split tag');
    }

    return row.tag;
  }

  private async assertClientExists(trainer: AuthContext, clientId: string): Promise<void> {
    const rows = await this.database.db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, clientId), eq(clients.trainerId, trainer.trainerId)))
      .limit(1);

    if (rows.length === 0) {
      throw new NotFoundError();
    }
  }

  private async readSplitTags(trainer: AuthContext, clientId: string): Promise<SplitTagsResponse> {
    const rows = await this.database.db
      .select({ tag: clientSplitTags.tag })
      .from(clientSplitTags)
      .where(and(eq(clientSplitTags.trainerId, trainer.trainerId), eq(clientSplitTags.clientId, clientId)))
      .orderBy(asc(clientSplitTags.createdAt), sql`rowid`);

    return { splitTags: rows.map(row => row.tag) };
  }

  private findSplitTagRow(trainerId: string, clientId: string, tagKey: string): SplitTagRow | undefined {
    return this.database.db
      .select({ id: clientSplitTags.id, tag: clientSplitTags.tag })
      .from(clientSplitTags)
      .where(
        and(
          eq(clientSplitTags.trainerId, trainerId),
          eq(clientSplitTags.clientId, clientId),
          eq(clientSplitTags.tagKey, tagKey)
        )
      )
      .get();
  }

  /**
   * Отбирает планы и тренировки клиента любого статуса, тег которых совпадает с ключом.
   * Сравнение — по `toSplitTagKey` в JS: `lower()` SQLite не меняет регистр кириллицы.
   */
  private selectTaggedRowIds(trainerId: string, clientId: string, tagKey: string): TaggedRowIds {
    const db = this.database.db;
    const matches = (row: { readonly splitTag: string }): boolean => toSplitTagKey(row.splitTag) === tagKey;

    const planIds = db
      .select({ id: plannedWorkouts.id, splitTag: plannedWorkouts.splitTag })
      .from(plannedWorkouts)
      .where(and(eq(plannedWorkouts.trainerId, trainerId), eq(plannedWorkouts.clientId, clientId)))
      .all()
      .filter(matches)
      .map(row => row.id);

    const workoutSessionIds = db
      .select({ id: workoutSessions.id, splitTag: workoutSessions.splitTag })
      .from(workoutSessions)
      .where(and(eq(workoutSessions.trainerId, trainerId), eq(workoutSessions.clientId, clientId)))
      .all()
      .filter(matches)
      .map(row => row.id);

    return { planIds, workoutSessionIds };
  }
}
