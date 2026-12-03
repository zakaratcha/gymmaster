import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import type { SplitTagsResponse, SplitTagUsageResponse } from '../../services/splitTags/splitTags.models.ts';
import { toSplitTagKey } from '../../services/splitTags/splitTags.utils.ts';
import type { AuthContext } from '../auth/authContext.ts';
import { getDb, getSqlite } from '../db/client.ts';
import { clients, clientSplitTags, plannedWorkouts, workoutSessions } from '../db/schema.ts';
import type { ValidatedAddSplitTagInput, ValidatedRenameSplitTagInput } from './splitTagsMapper.ts';

async function hasClient(auth: AuthContext, clientId: string): Promise<boolean> {
  const rows = await getDb()
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.trainerId, auth.trainerId)))
    .limit(1);

  return rows.length > 0;
}

async function readSplitTags(auth: AuthContext, clientId: string): Promise<SplitTagsResponse> {
  const rows = await getDb()
    .select({ tag: clientSplitTags.tag })
    .from(clientSplitTags)
    .where(and(eq(clientSplitTags.trainerId, auth.trainerId), eq(clientSplitTags.clientId, clientId)))
    .orderBy(asc(clientSplitTags.createdAt), sql`rowid`);

  return { splitTags: rows.map(row => row.tag) };
}

type SplitTagRow = {
  readonly id: string;
  readonly tag: string;
};

type TaggedRowIds = {
  readonly planIds: readonly string[];
  readonly workoutSessionIds: readonly string[];
};

function findSplitTagRow(trainerId: string, clientId: string, tagKey: string): SplitTagRow | undefined {
  return getDb()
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
function selectTaggedRowIds(trainerId: string, clientId: string, tagKey: string): TaggedRowIds {
  const db = getDb();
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

/**
 * Добавляет тег в пул клиента, если в пуле нет того же тега в другом регистре,
 * и возвращает написание из пула. Синхронная: вызывается внутри транзакций плана и тренировки.
 */
export function ensureSplitTag(trainerId: string, clientId: string, tag: string, now: string): string {
  const db = getDb();
  const value = tag.trim();
  const tagKey = toSplitTagKey(value);

  db.insert(clientSplitTags)
    .values({ id: randomUUID(), trainerId, clientId, tag: value, tagKey, createdAt: now })
    .onConflictDoNothing({ target: [clientSplitTags.clientId, clientSplitTags.tagKey] })
    .run();

  const row = db
    .select({ tag: clientSplitTags.tag })
    .from(clientSplitTags)
    .where(and(eq(clientSplitTags.clientId, clientId), eq(clientSplitTags.tagKey, tagKey)))
    .get();
  if (row === undefined) {
    throw new Error('Failed to ensure split tag');
  }

  return row.tag;
}

export async function listSplitTags(auth: AuthContext, clientId: string): Promise<SplitTagsResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  return await readSplitTags(auth, clientId);
}

export async function addSplitTag(
  auth: AuthContext,
  clientId: string,
  input: ValidatedAddSplitTagInput
): Promise<SplitTagsResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const now = new Date().toISOString();
  getSqlite().transaction(() => {
    ensureSplitTag(auth.trainerId, clientId, input.tag, now);
  })();

  return await readSplitTags(auth, clientId);
}

export async function renameSplitTag(
  auth: AuthContext,
  clientId: string,
  tag: string,
  input: ValidatedRenameSplitTagInput
): Promise<SplitTagsResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const renamed = getSqlite().transaction((): boolean => {
    const db = getDb();
    const tagKey = toSplitTagKey(tag);
    const source = findSplitTagRow(auth.trainerId, clientId, tagKey);
    if (source === undefined) {
      return false;
    }

    const newTag = input.tag;
    const newKey = toSplitTagKey(newTag);
    const target = newKey === tagKey ? undefined : findSplitTagRow(auth.trainerId, clientId, newKey);
    let resultTag = newTag;
    if (target === undefined) {
      db.update(clientSplitTags).set({ tag: newTag, tagKey: newKey }).where(eq(clientSplitTags.id, source.id)).run();
    } else {
      db.delete(clientSplitTags).where(eq(clientSplitTags.id, source.id)).run();
      resultTag = target.tag;
    }

    const { planIds, workoutSessionIds } = selectTaggedRowIds(auth.trainerId, clientId, tagKey);
    const now = new Date().toISOString();
    if (planIds.length > 0) {
      db.update(plannedWorkouts)
        .set({ splitTag: resultTag, updatedAt: now })
        .where(inArray(plannedWorkouts.id, [...planIds]))
        .run();
    }
    if (workoutSessionIds.length > 0) {
      db.update(workoutSessions)
        .set({ splitTag: resultTag, updatedAt: now })
        .where(inArray(workoutSessions.id, [...workoutSessionIds]))
        .run();
    }

    return true;
  })();
  if (!renamed) {
    return undefined;
  }

  return await readSplitTags(auth, clientId);
}

export async function deleteSplitTag(
  auth: AuthContext,
  clientId: string,
  tag: string
): Promise<SplitTagsResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const deleted = getDb()
    .delete(clientSplitTags)
    .where(
      and(
        eq(clientSplitTags.trainerId, auth.trainerId),
        eq(clientSplitTags.clientId, clientId),
        eq(clientSplitTags.tagKey, toSplitTagKey(tag))
      )
    )
    .run();
  if (deleted.changes === 0) {
    return undefined;
  }

  return await readSplitTags(auth, clientId);
}

export async function getSplitTagUsage(
  auth: AuthContext,
  clientId: string,
  tag: string
): Promise<SplitTagUsageResponse | undefined> {
  if (!(await hasClient(auth, clientId))) {
    return undefined;
  }

  const tagKey = toSplitTagKey(tag);
  if (findSplitTagRow(auth.trainerId, clientId, tagKey) === undefined) {
    return undefined;
  }

  const { planIds, workoutSessionIds } = selectTaggedRowIds(auth.trainerId, clientId, tagKey);
  return { planCount: planIds.length, workoutSessionCount: workoutSessionIds.length };
}
