import { workoutSessionsClient } from './workoutSessions.client';
import type {
  ActiveWorkoutSession,
  CompletedWorkoutSessionSummary,
  CreateWorkoutSessionRequest,
  UpdateWorkoutSessionRequest,
  WorkoutSession
} from './workoutSessions.models';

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
  payload: UpdateWorkoutSessionRequest
): Promise<WorkoutSession> {
  const response = await workoutSessionsClient.update(clientId, sessionId, payload);
  return response.workoutSession;
}

export async function completeWorkoutSession(clientId: string, sessionId: string): Promise<WorkoutSession> {
  const response = await workoutSessionsClient.complete(clientId, sessionId);
  return response.workoutSession;
}
