import { expect } from '@playwright/test';
import type { Page as PlaywrightPage } from 'playwright';

import type { ClientsListResponse } from '../../../../src/services/clients/clients.models';
import type { ExercisesListResponse } from '../../../../src/services/exercises/exercises.models';
import type { CreatePlannedWorkoutRequest } from '../../../../src/services/plans/plans.models';
import { getBaseUrl } from '../../config/env';
import { parsePlanText } from '../../utils/planText';

/**
 * Создаёт план запросами из сессии браузера: вход в браузере закрывает API-сессию harness
 * того же тренера, поэтому подготовка после входа идёт от имени страницы.
 */
export async function createPlanInBrowserSession(
  page: PlaywrightPage,
  clientName: string,
  splitTag: string,
  planText: string,
  restSeconds: number | null
): Promise<void> {
  const base = getBaseUrl();

  const clientsResponse = await page.request.get(`${base}/api/clients`);
  expect(clientsResponse.status()).toBe(200);
  const { clients } = (await clientsResponse.json()) as ClientsListResponse;
  const client = clients.find(item => item.name === clientName);
  if (client === undefined) {
    throw new Error(`Клиент "${clientName}" не найден`);
  }

  const exercisesResponse = await page.request.get(`${base}/api/exercises`);
  expect(exercisesResponse.status()).toBe(200);
  const { exercises } = (await exercisesResponse.json()) as ExercisesListResponse;

  const payload: CreatePlannedWorkoutRequest = {
    plannedDate: '2099-12-31',
    splitTag,
    exercises: parsePlanText(planText).map(({ name, sets }) => {
      const exercise = exercises.find(item => item.name === name);
      if (exercise === undefined) {
        throw new Error(`Упражнение "${name}" не найдено`);
      }

      return { exerciseId: exercise.id, sets, restSeconds };
    })
  };

  const response = await page.request.post(`${base}/api/clients/${client.id}/plans`, { data: payload });
  expect(response.status()).toBe(201);
}
