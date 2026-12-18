import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import Database from 'better-sqlite3';

import type { ExercisesListResponse } from '../../../../src/services/exercises/exercises.models';
import type { WeightRepsSet } from '../../../../src/services/setValues/setValues.models';
import type {
  CompletedWorkoutSessionsResponse,
  WorkoutSessionActiveResponse,
  WorkoutSessionResponse
} from '../../../../src/services/workoutSessions/workoutSessions.models';
import type { ProductionServer } from './productionServer';
import { productionServerUrl, startProductionServer } from './productionServer';
import { rawLogin } from './rawAuth';

const MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../../src/server/db/migrations'
);
/** Миграции схемы до появления состояний подходов: так базу создавал сервер прежней версии. */
export const LEGACY_MIGRATIONS = [
  '0001_init.sql',
  '0002_clients.sql',
  '0003_exercises.sql',
  '0004_planned_workouts.sql',
  '0005_workout_sessions.sql',
  '0006_client_split_tags.sql'
] as const;
const LEGACY_PASSWORD = 'legacy-secret-123';
const BCRYPT_COST = 4;

/** Данные базы до появления состояний подходов: учётка тренера и созданные тренировки. */
export type LegacySetsDatabase = {
  readonly email: string;
  readonly password: string;
  readonly trainerId: string;
  readonly exerciseIds: Map<string, string>;
  completedSession?: { readonly clientId: string; readonly sessionId: string };
  activeSession?: { readonly clientId: string; readonly sessionId: string };
};

export function openDatabase(server: ProductionServer): Database.Database {
  const db = new Database(server.dbPath);
  db.pragma('foreign_keys = ON');
  return db;
}

/** Схема из миграций `migrations` (по умолчанию `0001…0006`) и тренер во временной БД прод-сервера, до его старта. */
export async function createLegacySetsDatabase(
  server: ProductionServer,
  migrations: readonly string[] = LEGACY_MIGRATIONS
): Promise<LegacySetsDatabase> {
  const db = openDatabase(server);
  const now = new Date().toISOString();
  const trainerId = randomUUID();
  const email = `legacy-${trainerId}@local`;
  try {
    for (const file of migrations) {
      db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    }

    db.prepare(
      'INSERT INTO trainers (id, email, password, status, admin, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)'
    ).run(trainerId, email, await bcrypt.hash(LEGACY_PASSWORD, BCRYPT_COST), 'active', now, now);
  } finally {
    db.close();
  }

  return { email, password: LEGACY_PASSWORD, trainerId, exerciseIds: new Map() };
}

export function ensureExercise(db: Database.Database, legacy: LegacySetsDatabase, name: string, now: string): string {
  const existing = legacy.exerciseIds.get(name);
  if (existing !== undefined) {
    return existing;
  }

  const id = randomUUID();
  db.prepare(
    'INSERT INTO exercises (id, trainer_id, name, notes, archived_at, created_at, updated_at) VALUES (?, ?, ?, NULL, NULL, ?, ?)'
  ).run(id, legacy.trainerId, name, now, now);
  legacy.exerciseIds.set(name, id);
  return id;
}

/** Прод-сервер и база прежней версии, созданные шагом предусловия. */
export function requireLegacyDatabase(
  server: ProductionServer | undefined,
  legacy: LegacySetsDatabase | undefined
): { readonly server: ProductionServer; readonly legacy: LegacySetsDatabase } {
  if (server === undefined || legacy === undefined) {
    throw new Error('База прежней версии не создана');
  }

  return { server, legacy };
}

/** Рабочее упражнение тренера базы: название записывается как есть. */
export function insertLegacyExercise(server: ProductionServer, legacy: LegacySetsDatabase, name: string): void {
  const db = openDatabase(server);
  try {
    ensureExercise(db, legacy, name, new Date().toISOString());
  } finally {
    db.close();
  }
}

/** Архивное упражнение тренера базы: название записывается как есть. */
export function insertLegacyArchivedExercise(server: ProductionServer, legacy: LegacySetsDatabase, name: string): void {
  const db = openDatabase(server);
  const now = new Date().toISOString();
  try {
    const id = ensureExercise(db, legacy, name, now);
    db.prepare('UPDATE exercises SET archived_at = ? WHERE id = ?').run(now, id);
  } finally {
    db.close();
  }
}

/** Запускает прод-сервер на базе прежней версии по HTTP и ждёт прослушивания. */
export async function startOnLegacyDatabase(server: ProductionServer): Promise<void> {
  const start = await startProductionServer(server, { GYMMASTER_COOKIE_SECURE: 'false' });
  if (start.status !== 'listening') {
    throw new Error(`Прод-сервер завершился с кодом ${String(start.code)}:\n${server.output.join('\n')}`);
  }
}

/** Клиент с тренировкой и подходами одного упражнения, записанные в колонки схемы `0005`. */
export function insertLegacyWorkout(
  server: ProductionServer,
  legacy: LegacySetsDatabase,
  options: {
    readonly clientName: string;
    readonly status: 'completed' | 'in_progress';
    readonly exerciseName: string;
    readonly sets: readonly WeightRepsSet[];
  }
): { readonly clientId: string; readonly sessionId: string } {
  const db = openDatabase(server);
  const now = new Date().toISOString();
  const clientId = randomUUID();
  const sessionId = randomUUID();
  const sessionExerciseId = randomUUID();
  try {
    db.transaction(() => {
      const exerciseId = ensureExercise(db, legacy, options.exerciseName, now);
      db.prepare(
        'INSERT INTO clients (id, trainer_id, name, notes, body_weight_kg, created_at, updated_at) VALUES (?, ?, ?, NULL, NULL, ?, ?)'
      ).run(clientId, legacy.trainerId, options.clientName, now, now);
      db.prepare(
        `INSERT INTO workout_sessions
          (id, trainer_id, client_id, planned_workout_id, split_tag, status, started_at, completed_at, created_at, updated_at)
          VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`
      ).run(
        sessionId,
        legacy.trainerId,
        clientId,
        'ноги',
        options.status,
        now,
        options.status === 'completed' ? now : null,
        now,
        now
      );
      db.prepare(
        `INSERT INTO session_exercises (id, trainer_id, workout_session_id, exercise_id, position, created_at, updated_at)
          VALUES (?, ?, ?, ?, 0, ?, ?)`
      ).run(sessionExerciseId, legacy.trainerId, sessionId, exerciseId, now, now);
      const insertSet = db.prepare(
        `INSERT INTO session_sets (id, trainer_id, session_exercise_id, position, reps, weight_kg, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      options.sets.forEach((set, position) => {
        insertSet.run(randomUUID(), legacy.trainerId, sessionExerciseId, position, set.reps, set.weightKg, now, now);
      });
    })();
  } finally {
    db.close();
  }

  return { clientId, sessionId };
}

/** Ответы прод-сервера на чтение тренировок базы до обновления. */
export type LegacySetsResponses = {
  completed?: WorkoutSessionResponse;
  completedList?: CompletedWorkoutSessionsResponse;
  active?: WorkoutSessionActiveResponse;
};

/** Cookie сессии тренера базы после входа в прод-сервер. */
export async function loginLegacyTrainer(server: ProductionServer, legacy: LegacySetsDatabase): Promise<string> {
  const response = await rawLogin(productionServerUrl(server), { email: legacy.email, password: legacy.password });
  if (response.status !== 200 || response.sessionSetCookie === undefined) {
    throw new Error(`Вход в прод-сервер не удался: ${String(response.status)}`);
  }

  return response.sessionSetCookie.split(';', 1)[0] ?? '';
}

export async function getJson<T>(server: ProductionServer, cookie: string, apiPath: string): Promise<T> {
  const response = await fetch(`${productionServerUrl(server)}${apiPath}`, { headers: { Cookie: cookie } });
  if (response.status !== 200) {
    throw new Error(`GET ${apiPath} ответил ${String(response.status)}: ${await response.text()}`);
  }

  return (await response.json()) as T;
}

function sessionsPath(clientId: string): string {
  return `/api/clients/${encodeURIComponent(clientId)}/workout-sessions`;
}

/** Вход тренера базы и GET завершённой тренировки и списка завершённых. */
export async function readLegacyCompleted(
  server: ProductionServer,
  legacy: LegacySetsDatabase
): Promise<LegacySetsResponses> {
  const session = legacy.completedSession;
  if (session === undefined) {
    throw new Error('В базе нет завершённой тренировки');
  }

  const cookie = await loginLegacyTrainer(server, legacy);
  return {
    completed: await getJson(
      server,
      cookie,
      `${sessionsPath(session.clientId)}/${encodeURIComponent(session.sessionId)}`
    ),
    completedList: await getJson(server, cookie, sessionsPath(session.clientId))
  };
}

/** Вход тренера базы и GET активной тренировки клиента. */
export async function readLegacyActive(
  server: ProductionServer,
  legacy: LegacySetsDatabase
): Promise<LegacySetsResponses> {
  const session = legacy.activeSession;
  if (session === undefined) {
    throw new Error('В базе нет тренировки в процессе');
  }

  const cookie = await loginLegacyTrainer(server, legacy);
  return { active: await getJson(server, cookie, `${sessionsPath(session.clientId)}/active`) };
}

/** Вход тренера базы и GET рабочих упражнений справочника. */
export async function readLegacyExercises(
  server: ProductionServer,
  legacy: LegacySetsDatabase
): Promise<ExercisesListResponse> {
  const cookie = await loginLegacyTrainer(server, legacy);
  return await getJson(server, cookie, '/api/exercises');
}
