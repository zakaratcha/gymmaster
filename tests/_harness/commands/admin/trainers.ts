import { randomUUID } from 'node:crypto';

import { authClient } from '../../../../src/services/auth/auth.client';
import { clientsClient } from '../../../../src/services/clients/clients.client';
import type { Client, ClientResponse, CreateClientRequest } from '../../../../src/services/clients/clients.models';
import { exercisesClient } from '../../../../src/services/exercises/exercises.client';
import type {
  CreateExerciseRequest,
  DeleteExerciseResponse,
  Exercise,
  ExerciseResponse,
  UpdateExerciseRequest
} from '../../../../src/services/exercises/exercises.models';
import { plansClient } from '../../../../src/services/plans/plans.client';
import type {
  CreatePlannedWorkoutRequest,
  PlannedWorkout,
  PlanResponse
} from '../../../../src/services/plans/plans.models';
import { adminTrainersClient } from '../../../../src/services/trainers/trainers.client';
import type {
  AdminTrainer,
  AdminTrainersResponse,
  CreateTrainerRequest,
  Trainer,
  TrainerStatus
} from '../../../../src/services/trainers/trainers.models';
import { getEmailCookies, loginWithCredentials } from '../auth/apiSession';
import { createClientForTrainer } from '../clients/createClient';
import { requestAsAdmin, requestAsTrainer, requestWithEmailSession, requestWithoutAuth } from '../requestAs';
import {
  createScenarioTrainerEmail,
  rememberForeignClient,
  rememberScenarioTrainer,
  rememberSecondScenarioTrainer,
  requireScenarioTrainer,
  requireSecondScenarioTrainer,
  type ScenarioTrainer
} from './scenarioTrainer';

const MISSING_TRAINER_ID = '00000000-0000-0000-0000-000000000000';

type CreateTrainerExtra = {
  readonly roles?: readonly string[];
  readonly admin?: number;
};

function buildCreateBody(email: string, password: string, extra?: CreateTrainerExtra): CreateTrainerRequest {
  return { email, password, ...extra };
}

export async function listTrainersAsAdmin(): Promise<AdminTrainersResponse> {
  return await requestAsAdmin(adminTrainersClient.list);
}

export async function listTrainersAsTrainer(): Promise<AdminTrainersResponse> {
  return await requestAsTrainer(adminTrainersClient.list);
}

export async function listTrainersWithoutAuth(): Promise<AdminTrainersResponse> {
  return await requestWithoutAuth(adminTrainersClient.list);
}

export async function createTrainerAsAdmin(
  email: string,
  password: string,
  extra?: CreateTrainerExtra
): Promise<AdminTrainer> {
  const response = await requestAsAdmin(adminTrainersClient.create, buildCreateBody(email, password, extra));
  return response.trainer;
}

export async function createScenarioTrainerAsRoleless(password: string): Promise<AdminTrainer> {
  const email = createScenarioTrainerEmail();
  rememberScenarioTrainer({ email, password });
  const response = await requestAsTrainer(adminTrainersClient.create, { email, password });
  rememberScenarioTrainer({ id: response.trainer.id, email: response.trainer.email, password });
  return response.trainer;
}

export async function listTrainersAsStoredScenarioTrainer(): Promise<AdminTrainersResponse> {
  const { email } = requireScenarioTrainer();
  return await requestWithEmailSession(email, adminTrainersClient.list);
}

export async function createScenarioTrainerAsAdmin(
  password: string,
  extra?: CreateTrainerExtra
): Promise<AdminTrainer> {
  const email = createScenarioTrainerEmail();
  rememberScenarioTrainer({ email, password });
  const trainer = await createTrainerAsAdmin(email, password, extra);
  rememberScenarioTrainer({ id: trainer.id, email: trainer.email, password });
  return trainer;
}

export async function createSecondScenarioTrainerAsAdmin(password: string): Promise<AdminTrainer> {
  const email = createScenarioTrainerEmail();
  rememberSecondScenarioTrainer({ email, password });
  const trainer = await createTrainerAsAdmin(email, password);
  rememberSecondScenarioTrainer({ id: trainer.id, email: trainer.email, password });
  return trainer;
}

export async function setScenarioTrainerStatus(status: TrainerStatus): Promise<AdminTrainer> {
  const trainer = requireScenarioTrainer();
  if (trainer.id === undefined) {
    throw new Error('У учётки сценария нет id');
  }

  const response = await requestAsAdmin(adminTrainersClient.setStatus, trainer.id, { status });
  return response.trainer;
}

export async function resetScenarioTrainerPassword(password: string): Promise<void> {
  const trainer = requireScenarioTrainer();
  if (trainer.id === undefined) {
    throw new Error('У учётки сценария нет id');
  }

  await requestAsAdmin(adminTrainersClient.resetPassword, trainer.id, { password });
}

export async function setMissingTrainerStatus(status: TrainerStatus): Promise<AdminTrainer> {
  const response = await requestAsAdmin(adminTrainersClient.setStatus, MISSING_TRAINER_ID, { status });
  return response.trainer;
}

export async function resetMissingTrainerPassword(password: string): Promise<void> {
  await requestAsAdmin(adminTrainersClient.resetPassword, MISSING_TRAINER_ID, { password });
}

async function ensureTrainerSession({ email, password }: ScenarioTrainer): Promise<string> {
  if (getEmailCookies(email) === undefined) {
    const result = await loginWithCredentials(email, password);
    if (!result.ok) {
      throw new Error(result.error);
    }
  }

  return email;
}

export async function ensureScenarioTrainerSession(): Promise<string> {
  return await ensureTrainerSession(requireScenarioTrainer());
}

export async function ensureSecondScenarioTrainerSession(): Promise<string> {
  return await ensureTrainerSession(requireSecondScenarioTrainer());
}

/** Запрос от созданного тренера сценария; сессия открывается при первом обращении. */
export async function requestAsScenarioTrainer<R, A extends unknown[]>(
  clientMethod: (...args: A) => Promise<R>,
  ...args: A
): Promise<R> {
  return await requestWithEmailSession(await ensureScenarioTrainerSession(), clientMethod, ...args);
}

export async function listScenarioTrainerExercises(includeArchived = false): Promise<readonly Exercise[]> {
  const email = await ensureScenarioTrainerSession();
  const response = await requestWithEmailSession(email, exercisesClient.list, includeArchived);
  return response.exercises;
}

export async function createScenarioTrainerExercise(payload: CreateExerciseRequest): Promise<Exercise> {
  const email = await ensureScenarioTrainerSession();
  const response = await requestWithEmailSession<ExerciseResponse, [CreateExerciseRequest]>(
    email,
    exercisesClient.create,
    payload
  );
  return response.exercise;
}

export async function createSecondScenarioTrainerExercise(payload: CreateExerciseRequest): Promise<Exercise> {
  const email = await ensureSecondScenarioTrainerSession();
  const response = await requestWithEmailSession<ExerciseResponse, [CreateExerciseRequest]>(
    email,
    exercisesClient.create,
    payload
  );
  return response.exercise;
}

export async function updateScenarioTrainerExercise(id: string, payload: UpdateExerciseRequest): Promise<Exercise> {
  const email = await ensureScenarioTrainerSession();
  const response = await requestWithEmailSession<ExerciseResponse, [string, UpdateExerciseRequest]>(
    email,
    exercisesClient.update,
    id,
    payload
  );
  return response.exercise;
}

export async function deleteScenarioTrainerExercise(id: string): Promise<DeleteExerciseResponse> {
  const email = await ensureScenarioTrainerSession();
  return await requestWithEmailSession(email, exercisesClient.delete, id);
}

export async function listScenarioTrainerCustomTags(): Promise<readonly string[]> {
  const email = await ensureScenarioTrainerSession();
  const response = await requestWithEmailSession(email, exercisesClient.listCustomTags);
  return response.customTags;
}

export async function archiveScenarioTrainerExercises(): Promise<void> {
  for (const exercise of await listScenarioTrainerExercises()) {
    await updateScenarioTrainerExercise(exercise.id, { archived: true });
  }
}

export async function createScenarioTrainerPlan(
  clientId: string,
  payload: CreatePlannedWorkoutRequest
): Promise<PlannedWorkout> {
  const email = await ensureScenarioTrainerSession();
  const response = await requestWithEmailSession<PlanResponse, [string, CreatePlannedWorkoutRequest]>(
    email,
    plansClient.create,
    clientId,
    payload
  );
  return response.plan;
}

export async function listScenarioTrainerPlans(clientId: string): Promise<readonly PlannedWorkout[]> {
  const email = await ensureScenarioTrainerSession();
  const response = await requestWithEmailSession(email, plansClient.list, clientId);
  return response.plans;
}

export async function createScenarioTrainerClient(payload: CreateClientRequest): Promise<Client> {
  const email = await ensureScenarioTrainerSession();
  const response = await requestWithEmailSession<ClientResponse, [CreateClientRequest]>(
    email,
    clientsClient.create,
    payload
  );
  return response.client;
}

export async function listScenarioTrainerClients(): Promise<readonly Client[]> {
  const email = await ensureScenarioTrainerSession();
  const response = await requestWithEmailSession(email, clientsClient.list);
  return response.clients;
}

export async function blockOwnTrainerAccount(): Promise<void> {
  const current = await requestAsAdmin(authClient.getCurrentUser);
  await requestAsAdmin(adminTrainersClient.setStatus, current.trainer.id, { status: 'blocked' });
}

export async function resetOwnTrainerPassword(password: string): Promise<void> {
  const current = await requestAsAdmin(authClient.getCurrentUser);
  await requestAsAdmin(adminTrainersClient.resetPassword, current.trainer.id, { password });
}

export async function readCurrentAdmin(): Promise<Trainer> {
  const response = await requestAsAdmin(authClient.getCurrentUser);
  return response.trainer;
}

export async function createForeignClient(): Promise<Client> {
  const name = `Чужой клиент ${randomUUID()}`;
  const client = await createClientForTrainer({ name });
  rememberForeignClient({ id: client.id, name: client.name });
  return client;
}
