import type {
  DeleteExerciseResponse,
  Exercise,
  ExercisesListResponse
} from '../../../../src/services/exercises/exercises.models';
import { type ProductionServer, productionServerUrl } from './productionServer';

/** Запрос с cookie сессии из `Set-Cookie` входа; ответ не 200 — ошибка. */
async function request<T>(server: ProductionServer, loginSetCookie: string, method: string, path: string): Promise<T> {
  const response = await fetch(`${productionServerUrl(server)}/api/exercises${path}`, {
    method,
    headers: { Cookie: loginSetCookie.split(';', 1)[0] ?? '' }
  });
  if (response.status !== 200) {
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
