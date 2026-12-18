import { boundClass } from 'autobind-decorator';

import type { RequestConfig } from '../api/api.models';
import { api } from '../api/api.service';
import { ApiClient } from '../api/ApiClient';
import type {
  ActiveWorkoutSessionsResponse,
  CompletedWorkoutSessionsResponse,
  CompleteWorkoutSessionRequest,
  CreateWorkoutSessionRequest,
  UpdateWorkoutSessionRequest,
  WorkoutSessionActiveResponse,
  WorkoutSessionLatestCompletedResponse,
  WorkoutSessionPreviousResponse,
  WorkoutSessionResponse
} from './workoutSessions.models';

@boundClass
class WorkoutSessionsClient extends ApiClient {
  private static _instance: WorkoutSessionsClient;

  static get instance(): WorkoutSessionsClient {
    return this._instance ?? (this._instance = new this());
  }

  private getWorkoutSessionsUrl(clientId: string): string {
    return `${this.getApiUrl()}/clients/${encodeURIComponent(clientId)}/workout-sessions`;
  }

  private getWorkoutSessionUrl(clientId: string, sessionId: string): string {
    return `${this.getWorkoutSessionsUrl(clientId)}/${encodeURIComponent(sessionId)}`;
  }

  private getTrainerWorkoutSessionsUrl(): string {
    return `${this.getApiUrl()}/workout-sessions`;
  }

  async getTrainerActive(): Promise<ActiveWorkoutSessionsResponse> {
    return await api.get<ActiveWorkoutSessionsResponse>(`${this.getTrainerWorkoutSessionsUrl()}/active`, {
      cache: { disabled: true }
    });
  }

  async create(clientId: string, payload: CreateWorkoutSessionRequest): Promise<WorkoutSessionResponse> {
    return await api.post<WorkoutSessionResponse>(this.getWorkoutSessionsUrl(clientId), payload);
  }

  async listCompleted(clientId: string, splitTag?: string): Promise<CompletedWorkoutSessionsResponse> {
    return await api.get<CompletedWorkoutSessionsResponse>(this.getWorkoutSessionsUrl(clientId), {
      params: splitTag === undefined ? undefined : { splitTag },
      cache: { disabled: true }
    });
  }

  async getActive(clientId: string): Promise<WorkoutSessionActiveResponse> {
    return await api.get<WorkoutSessionActiveResponse>(`${this.getWorkoutSessionsUrl(clientId)}/active`, {
      cache: { disabled: true }
    });
  }

  async getLatestCompleted(clientId: string): Promise<WorkoutSessionLatestCompletedResponse> {
    return await api.get<WorkoutSessionLatestCompletedResponse>(
      `${this.getWorkoutSessionsUrl(clientId)}/latest-completed`,
      {
        cache: { disabled: true }
      }
    );
  }

  async getById(clientId: string, sessionId: string): Promise<WorkoutSessionResponse> {
    return await api.get<WorkoutSessionResponse>(this.getWorkoutSessionUrl(clientId, sessionId), {
      cache: { disabled: true }
    });
  }

  async getPrevious(clientId: string, sessionId: string): Promise<WorkoutSessionPreviousResponse> {
    return await api.get<WorkoutSessionPreviousResponse>(`${this.getWorkoutSessionUrl(clientId, sessionId)}/previous`, {
      cache: { disabled: true }
    });
  }

  async update(
    clientId: string,
    sessionId: string,
    payload: UpdateWorkoutSessionRequest,
    config?: RequestConfig
  ): Promise<WorkoutSessionResponse> {
    return await api.patch<WorkoutSessionResponse>(this.getWorkoutSessionUrl(clientId, sessionId), payload, config);
  }

  async complete(
    clientId: string,
    sessionId: string,
    payload?: CompleteWorkoutSessionRequest
  ): Promise<WorkoutSessionResponse> {
    return await api.post<WorkoutSessionResponse>(
      `${this.getWorkoutSessionUrl(clientId, sessionId)}/complete`,
      payload
    );
  }

  async cancel(clientId: string, sessionId: string): Promise<void> {
    await api.delete<void>(this.getWorkoutSessionUrl(clientId, sessionId));
  }
}

export const workoutSessionsClient = WorkoutSessionsClient.instance;
