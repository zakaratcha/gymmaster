import { api } from '../../../../src/services/api/api.service';
import type { SetValueInput } from '../../../../src/services/setValues/setValues.models';
import { workoutSessionsClient } from '../../../../src/services/workoutSessions/workoutSessions.client';
import type {
  ActiveWorkoutSessionsResponse,
  CompletedWorkoutSessionsResponse,
  CompleteWorkoutSessionRequest,
  CreateWorkoutSessionRequest,
  UpdateWorkoutSessionRequest,
  WorkoutSession,
  WorkoutSessionActiveResponse,
  WorkoutSessionLatestCompletedResponse,
  WorkoutSessionPreviousResponse,
  WorkoutSessionResponse,
  WorkoutSessionSet,
  WorkoutSessionSetInput
} from '../../../../src/services/workoutSessions/workoutSessions.models';
import { requestAsAdmin, requestAsTrainer, requestWithoutAuth } from '../requestAs';

export async function createWorkoutSession(
  clientId: string,
  payload: CreateWorkoutSessionRequest
): Promise<WorkoutSessionResponse> {
  return await requestAsAdmin<WorkoutSessionResponse, [string, CreateWorkoutSessionRequest]>(
    workoutSessionsClient.create,
    clientId,
    payload
  );
}

export async function createWorkoutSessionForTrainer(
  clientId: string,
  payload: CreateWorkoutSessionRequest
): Promise<WorkoutSessionResponse> {
  return await requestAsTrainer<WorkoutSessionResponse, [string, CreateWorkoutSessionRequest]>(
    workoutSessionsClient.create,
    clientId,
    payload
  );
}

export async function createWorkoutSessionWithoutAuth(
  clientId: string,
  payload: CreateWorkoutSessionRequest
): Promise<WorkoutSessionResponse> {
  return await requestWithoutAuth<WorkoutSessionResponse, [string, CreateWorkoutSessionRequest]>(
    workoutSessionsClient.create,
    clientId,
    payload
  );
}

export async function getActiveWorkoutSession(clientId: string): Promise<WorkoutSessionActiveResponse> {
  return await requestAsAdmin<WorkoutSessionActiveResponse, [string]>(workoutSessionsClient.getActive, clientId);
}

export async function getActiveWorkoutSessionForTrainer(clientId: string): Promise<WorkoutSessionActiveResponse> {
  return await requestAsTrainer<WorkoutSessionActiveResponse, [string]>(workoutSessionsClient.getActive, clientId);
}

export async function getActiveWorkoutSessionWithoutAuth(clientId: string): Promise<WorkoutSessionActiveResponse> {
  return await requestWithoutAuth<WorkoutSessionActiveResponse, [string]>(workoutSessionsClient.getActive, clientId);
}

export async function getLatestCompletedWorkoutSession(
  clientId: string
): Promise<WorkoutSessionLatestCompletedResponse> {
  return await requestAsAdmin<WorkoutSessionLatestCompletedResponse, [string]>(
    workoutSessionsClient.getLatestCompleted,
    clientId
  );
}

export async function getLatestCompletedWorkoutSessionForTrainer(
  clientId: string
): Promise<WorkoutSessionLatestCompletedResponse> {
  return await requestAsTrainer<WorkoutSessionLatestCompletedResponse, [string]>(
    workoutSessionsClient.getLatestCompleted,
    clientId
  );
}

export async function getLatestCompletedWorkoutSessionWithoutAuth(
  clientId: string
): Promise<WorkoutSessionLatestCompletedResponse> {
  return await requestWithoutAuth<WorkoutSessionLatestCompletedResponse, [string]>(
    workoutSessionsClient.getLatestCompleted,
    clientId
  );
}

export async function listActiveWorkoutSessions(): Promise<ActiveWorkoutSessionsResponse> {
  return await requestAsAdmin<ActiveWorkoutSessionsResponse, []>(workoutSessionsClient.getTrainerActive);
}

export async function listActiveWorkoutSessionsForTrainer(): Promise<ActiveWorkoutSessionsResponse> {
  return await requestAsTrainer<ActiveWorkoutSessionsResponse, []>(workoutSessionsClient.getTrainerActive);
}

export async function listActiveWorkoutSessionsWithoutAuth(): Promise<ActiveWorkoutSessionsResponse> {
  return await requestWithoutAuth<ActiveWorkoutSessionsResponse, []>(workoutSessionsClient.getTrainerActive);
}

export async function getWorkoutSession(clientId: string, sessionId: string): Promise<WorkoutSessionResponse> {
  return await requestAsAdmin<WorkoutSessionResponse, [string, string]>(
    workoutSessionsClient.getById,
    clientId,
    sessionId
  );
}

export async function getWorkoutSessionForTrainer(
  clientId: string,
  sessionId: string
): Promise<WorkoutSessionResponse> {
  return await requestAsTrainer<WorkoutSessionResponse, [string, string]>(
    workoutSessionsClient.getById,
    clientId,
    sessionId
  );
}

export async function getWorkoutSessionWithoutAuth(
  clientId: string,
  sessionId: string
): Promise<WorkoutSessionResponse> {
  return await requestWithoutAuth<WorkoutSessionResponse, [string, string]>(
    workoutSessionsClient.getById,
    clientId,
    sessionId
  );
}

export async function getPreviousWorkoutSession(
  clientId: string,
  sessionId: string
): Promise<WorkoutSessionPreviousResponse> {
  return await requestAsAdmin<WorkoutSessionPreviousResponse, [string, string]>(
    workoutSessionsClient.getPrevious,
    clientId,
    sessionId
  );
}

export async function getPreviousWorkoutSessionWithoutAuth(
  clientId: string,
  sessionId: string
): Promise<WorkoutSessionPreviousResponse> {
  return await requestWithoutAuth<WorkoutSessionPreviousResponse, [string, string]>(
    workoutSessionsClient.getPrevious,
    clientId,
    sessionId
  );
}

export async function updateWorkoutSession(
  clientId: string,
  sessionId: string,
  payload: UpdateWorkoutSessionRequest
): Promise<WorkoutSessionResponse> {
  return await requestAsAdmin<WorkoutSessionResponse, [string, string, UpdateWorkoutSessionRequest]>(
    workoutSessionsClient.update,
    clientId,
    sessionId,
    payload
  );
}

export async function updateWorkoutSessionForTrainer(
  clientId: string,
  sessionId: string,
  payload: UpdateWorkoutSessionRequest
): Promise<WorkoutSessionResponse> {
  return await requestAsTrainer<WorkoutSessionResponse, [string, string, UpdateWorkoutSessionRequest]>(
    workoutSessionsClient.update,
    clientId,
    sessionId,
    payload
  );
}

export async function updateWorkoutSessionWithoutAuth(
  clientId: string,
  sessionId: string,
  payload: UpdateWorkoutSessionRequest
): Promise<WorkoutSessionResponse> {
  return await requestWithoutAuth<WorkoutSessionResponse, [string, string, UpdateWorkoutSessionRequest]>(
    workoutSessionsClient.update,
    clientId,
    sessionId,
    payload
  );
}

/** Значения подхода тренировки в виде запроса. */
export function toSetValueInputs({ values }: Pick<WorkoutSessionSet, 'values'>): SetValueInput[] {
  return values.map(({ measure, value }) => ({ measureId: measure.id, value }));
}

/** Тело сохранения факта из тренировки: подходы с прежними `id`; `mapSet` меняет подход, позиции — от нуля. */
export function toUpdateWorkoutSessionRequest(
  session: WorkoutSession,
  mapSet: (
    set: Required<WorkoutSessionSetInput>,
    exerciseName: string,
    setPosition: number,
    exercisePosition: number
  ) => WorkoutSessionSetInput = set => set
): UpdateWorkoutSessionRequest {
  return {
    exercises: session.exercises.map((exercise, exercisePosition) => ({
      exerciseId: exercise.exerciseId,
      sets: exercise.sets.map((set, setPosition) =>
        mapSet(
          { id: set.id, values: toSetValueInputs(set), status: set.status },
          exercise.exerciseName,
          setPosition,
          exercisePosition
        )
      )
    }))
  };
}

/** Отмечает все подходы тренировки выполненными: GET тренировки и сохранение факта с теми же `id`. */
export async function markAllWorkoutSetsDone(clientId: string, sessionId: string): Promise<WorkoutSessionResponse> {
  const { workoutSession } = await getWorkoutSession(clientId, sessionId);
  return await updateWorkoutSession(
    clientId,
    sessionId,
    toUpdateWorkoutSessionRequest(workoutSession, set => ({ ...set, status: 'done' }))
  );
}

/** Без `payload` запрос уходит без тела. */
export async function completeWorkoutSession(
  clientId: string,
  sessionId: string,
  payload?: CompleteWorkoutSessionRequest
): Promise<WorkoutSessionResponse> {
  return await requestAsAdmin<WorkoutSessionResponse, [string, string, CompleteWorkoutSessionRequest?]>(
    workoutSessionsClient.complete,
    clientId,
    sessionId,
    payload
  );
}

export async function completeWorkoutSessionForTrainer(
  clientId: string,
  sessionId: string
): Promise<WorkoutSessionResponse> {
  return await requestAsTrainer<WorkoutSessionResponse, [string, string]>(
    workoutSessionsClient.complete,
    clientId,
    sessionId
  );
}

export async function completeWorkoutSessionWithoutAuth(
  clientId: string,
  sessionId: string
): Promise<WorkoutSessionResponse> {
  return await requestWithoutAuth<WorkoutSessionResponse, [string, string]>(
    workoutSessionsClient.complete,
    clientId,
    sessionId
  );
}

export async function listCompletedWorkoutSessions(
  clientId: string,
  splitTag?: string
): Promise<CompletedWorkoutSessionsResponse> {
  return await requestAsAdmin<CompletedWorkoutSessionsResponse, [string, string?]>(
    workoutSessionsClient.listCompleted,
    clientId,
    splitTag
  );
}

export async function listCompletedWorkoutSessionsForTrainer(
  clientId: string
): Promise<CompletedWorkoutSessionsResponse> {
  return await requestAsTrainer<CompletedWorkoutSessionsResponse, [string]>(
    workoutSessionsClient.listCompleted,
    clientId
  );
}

export async function listCompletedWorkoutSessionsWithoutAuth(
  clientId: string
): Promise<CompletedWorkoutSessionsResponse> {
  return await requestWithoutAuth<CompletedWorkoutSessionsResponse, [string]>(
    workoutSessionsClient.listCompleted,
    clientId
  );
}

// Клиент API передаёт тег одним параметром, поэтому повтор splitTag собирается в URL вручную.
function getCompletedWorkoutSessionsUrlWithTags(clientId: string, splitTags: readonly string[]): string {
  const query = new URLSearchParams(splitTags.map(splitTag => ['splitTag', splitTag]));

  return `${api.baseUrl}/api/clients/${encodeURIComponent(clientId)}/workout-sessions?${query.toString()}`;
}

export async function listCompletedWorkoutSessionsWithRepeatedTag(
  clientId: string,
  splitTags: readonly string[]
): Promise<CompletedWorkoutSessionsResponse> {
  return await requestAsAdmin<CompletedWorkoutSessionsResponse, [string]>(
    url => api.get<CompletedWorkoutSessionsResponse>(url, { cache: { disabled: true } }),
    getCompletedWorkoutSessionsUrlWithTags(clientId, splitTags)
  );
}

// Клиент отмены не возвращает ответ, а контракт требует именно 204: статус читается из ответа fetch.
async function readCancelStatus(cancel: () => Promise<void>): Promise<number> {
  const originalFetch = globalThis.fetch;
  let status: number | undefined;
  globalThis.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    if (init?.method === 'DELETE') {
      status = response.status;
    }

    return response;
  };

  try {
    await cancel();
  } finally {
    globalThis.fetch = originalFetch;
  }

  if (status === undefined) {
    throw new Error('Запрос отмены тренировки не отправлен');
  }

  return status;
}

export async function cancelWorkoutSession(clientId: string, sessionId: string): Promise<number> {
  return await readCancelStatus(() =>
    requestAsAdmin<void, [string, string]>(workoutSessionsClient.cancel, clientId, sessionId)
  );
}

export async function cancelWorkoutSessionForTrainer(clientId: string, sessionId: string): Promise<number> {
  return await readCancelStatus(() =>
    requestAsTrainer<void, [string, string]>(workoutSessionsClient.cancel, clientId, sessionId)
  );
}

export async function cancelWorkoutSessionWithoutAuth(clientId: string, sessionId: string): Promise<number> {
  return await readCancelStatus(() =>
    requestWithoutAuth<void, [string, string]>(workoutSessionsClient.cancel, clientId, sessionId)
  );
}
