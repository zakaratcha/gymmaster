import type {
  CreateExerciseRequest,
  DeleteExerciseResponse,
  Exercise,
  ExerciseResponse,
  ExercisesListResponse,
  UpdateExerciseRequest
} from '../../../../src/services/exercises/exercises.models';
import { type ProductionServer, productionServerUrl } from './productionServer';

/** Запрос с cookie сессии из `Set-Cookie` входа; ответ с ошибкой бросает исключение. */
async function request<T>(
  server: ProductionServer,
  loginSetCookie: string,
  method: string,
  path: string,
  body?: CreateExerciseRequest | UpdateExerciseRequest
): Promise<T> {
  const response = await fetch(`${productionServerUrl(server)}/api/exercises${path}`, {
    method,
    headers: {
      Cookie: loginSetCookie.split(';', 1)[0] ?? '',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!response.ok) {
    throw new Error(`${method} /api/exercises${path} ответил ${String(response.status)}: ${await response.text()}`);
  }

  return (await response.json()) as T;
}

/** Упражнения тренера на прод-сервере вместе с архивными. */
export async function listProductionExercises(
  server: ProductionServer,
  loginSetCookie: string
): Promise<readonly Exercise[]> {
  const { exercises } = await request<ExercisesListResponse>(server, loginSetCookie, 'GET', '?includeArchived=true');
  return exercises;
}

export async function deleteProductionExercise(
  server: ProductionServer,
  loginSetCookie: string,
  id: string
): Promise<DeleteExerciseResponse> {
  return await request<DeleteExerciseResponse>(server, loginSetCookie, 'DELETE', `/${encodeURIComponent(id)}`);
}

export async function createProductionExercise(
  server: ProductionServer,
  loginSetCookie: string,
  payload: CreateExerciseRequest
): Promise<Exercise> {
  const { exercise } = await request<ExerciseResponse>(server, loginSetCookie, 'POST', '', payload);
  return exercise;
}

export async function updateProductionExercise(
  server: ProductionServer,
  loginSetCookie: string,
  id: string,
  payload: UpdateExerciseRequest
): Promise<Exercise> {
  const path = `/${encodeURIComponent(id)}`;
  const { exercise } = await request<ExerciseResponse>(server, loginSetCookie, 'PATCH', path, payload);
  return exercise;
}
