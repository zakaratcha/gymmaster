import { ApiError, type RequestConfig } from '../api/api.models';
import type { WorkoutFactBackup } from './workoutFact.models';
import { workoutSessionsClient } from './workoutSessions.client';
import type {
  ActiveWorkoutSession,
  CompletedWorkoutSessionSummary,
  CompleteWorkoutSessionRequest,
  CreateWorkoutSessionRequest,
  UpdateWorkoutSessionRequest,
  WorkoutFocus,
  WorkoutSession
} from './workoutSessions.models';
import { isWorkoutFactBackup, isWorkoutFocus } from './workoutSessions.typeguards';

const WORKOUT_FOCUS_STORAGE_KEY_PREFIX = 'gymmaster:workoutFocus:';
const WORKOUT_FACT_STORAGE_KEY_PREFIX = 'gymmaster:workoutFact:';
// Ключи упразднённого отдыха между подходами: прежняя версия хранила по ним таймеры отдыха.
const LEGACY_REST_STORAGE_KEY_PREFIX = 'gymmaster:workoutRest:';

function workoutFocusStorageKey(sessionId: string): string {
  return `${WORKOUT_FOCUS_STORAGE_KEY_PREFIX}${sessionId}`;
}

export function readWorkoutFocus(sessionId: string): WorkoutFocus | null {
  try {
    const raw = sessionStorage.getItem(workoutFocusStorageKey(sessionId));
    if (raw === null) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    return isWorkoutFocus(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveWorkoutFocus(sessionId: string, focus: WorkoutFocus): void {
  try {
    sessionStorage.setItem(
      workoutFocusStorageKey(sessionId),
      JSON.stringify({ position: focus.position, exerciseId: focus.exerciseId })
    );
  } catch {
    // Хранилище недоступно: текущим после перезагрузки станет первое упражнение.
  }
}

function workoutFactStorageKey(sessionId: string): string {
  return `${WORKOUT_FACT_STORAGE_KEY_PREFIX}${sessionId}`;
}

/** Копия несохранённого факта тренировки в этой вкладке браузера. */
export function readWorkoutFactBackup(sessionId: string): WorkoutFactBackup | null {
  try {
    const raw = sessionStorage.getItem(workoutFactStorageKey(sessionId));
    if (raw === null) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    return isWorkoutFactBackup(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveWorkoutFactBackup(sessionId: string, backup: WorkoutFactBackup): void {
  try {
    sessionStorage.setItem(workoutFactStorageKey(sessionId), JSON.stringify({ drafts: backup.drafts }));
  } catch {
    // Хранилище недоступно: несохранённое переживёт уход с вкладки, но не перезагрузку.
  }
}

export function clearWorkoutFactBackup(sessionId: string): void {
  try {
    sessionStorage.removeItem(workoutFactStorageKey(sessionId));
  } catch {
    // Хранилище недоступно: копии нет.
  }
}

/** Убирает из этой вкладки браузера записи, оставшиеся от прежней версии. */
export function removeLegacyRestStorage(): void {
  try {
    // Сначала ключи, потом удаление: удаление во время обхода сдвигает индексы `key(i)`.
    const keys: string[] = [];
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(LEGACY_REST_STORAGE_KEY_PREFIX) === true) {
        keys.push(key);
      }
    }

    for (const key of keys) {
      sessionStorage.removeItem(key);
    }
  } catch {
    // Хранилище недоступно: удалять нечего.
  }
}

export async function listActiveWorkoutSessions(): Promise<readonly ActiveWorkoutSession[]> {
  const response = await workoutSessionsClient.getTrainerActive();
  return response.workoutSessions;
}

export async function createWorkoutSession(
  clientId: string,
  payload: CreateWorkoutSessionRequest
): Promise<WorkoutSession> {
  const response = await workoutSessionsClient.create(clientId, payload);
  return response.workoutSession;
}

export async function listCompletedWorkoutSessions(
  clientId: string,
  splitTag?: string
): Promise<readonly CompletedWorkoutSessionSummary[]> {
  const response = await workoutSessionsClient.listCompleted(clientId, splitTag);
  return response.workoutSessions;
}

export async function getActiveWorkoutSession(clientId: string): Promise<WorkoutSession | null> {
  const response = await workoutSessionsClient.getActive(clientId);
  return response.workoutSession;
}

export async function getLatestCompletedWorkoutSession(clientId: string): Promise<WorkoutSession | null> {
  const response = await workoutSessionsClient.getLatestCompleted(clientId);
  return response.workoutSession;
}

export async function getWorkoutSession(clientId: string, sessionId: string): Promise<WorkoutSession> {
  const response = await workoutSessionsClient.getById(clientId, sessionId);
  return response.workoutSession;
}

export async function getPreviousWorkoutSession(clientId: string, sessionId: string): Promise<WorkoutSession | null> {
  const response = await workoutSessionsClient.getPrevious(clientId, sessionId);
  return response.workoutSession;
}

export async function updateWorkoutSession(
  clientId: string,
  sessionId: string,
  payload: UpdateWorkoutSessionRequest,
  config?: RequestConfig
): Promise<WorkoutSession> {
  const response = await workoutSessionsClient.update(clientId, sessionId, payload, config);
  return response.workoutSession;
}

export async function completeWorkoutSession(
  clientId: string,
  sessionId: string,
  payload?: CompleteWorkoutSessionRequest
): Promise<WorkoutSession> {
  const response = await workoutSessionsClient.complete(clientId, sessionId, payload);
  return response.workoutSession;
}

export async function cancelWorkoutSession(clientId: string, sessionId: string): Promise<void> {
  try {
    await workoutSessionsClient.cancel(clientId, sessionId);
  } catch (error) {
    // 404 — тренировку уже отменили в другом месте.
    if (error instanceof ApiError && error.status === 404) {
      return;
    }

    throw error;
  }
}
