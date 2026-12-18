import type { APIResponse, Page } from 'playwright';

import type { ClientsListResponse } from '../../../../src/services/clients/clients.models';
import { type MeasureKind, readyMeasures } from '../../../../src/services/exercises/exerciseMeasures.models';
import type {
  Exercise,
  ExerciseResponse,
  ExercisesListResponse
} from '../../../../src/services/exercises/exercises.models';
import type { PlansListResponse } from '../../../../src/services/plans/plans.models';
import { toSetInput } from '../../utils/setValues';

/**
 * Действия тренера в другой вкладке: запросы с cookie браузера, открытая страница о них не знает.
 * Отдельный вход через API отозвал бы сессию браузера.
 */
function apiUrl(page: Page, path: string): string {
  return `${new URL(page.url()).origin}/api${path}`;
}

async function expectOk(response: APIResponse): Promise<APIResponse> {
  if (!response.ok()) {
    throw new Error(`${response.url()} ответил ${String(response.status())}: ${await response.text()}`);
  }

  return response;
}

async function getJson<T>(page: Page, path: string): Promise<T> {
  const response = await expectOk(await page.request.get(apiUrl(page, path)));
  return (await response.json()) as T;
}

async function findClientId(page: Page, name: string): Promise<string> {
  const { clients } = await getJson<ClientsListResponse>(page, '/clients');
  const client = clients.find(item => item.name === name);
  if (client === undefined) {
    throw new Error(`Нет клиента «${name}» у тренера`);
  }

  return client.id;
}

async function findExercise(page: Page, name: string): Promise<Exercise> {
  const { exercises } = await getJson<ExercisesListResponse>(page, '/exercises?includeArchived=true');
  const exercise = exercises.find(item => item.name === name);
  if (exercise === undefined) {
    throw new Error(`Нет упражнения «${name}» у тренера`);
  }

  return exercise;
}

async function setArchived(page: Page, id: string, archived: boolean): Promise<void> {
  await expectOk(await page.request.patch(apiUrl(page, `/exercises/${id}`), { data: { archived } }));
}

async function createPlan(page: Page, clientName: string, exerciseId: string): Promise<void> {
  const clientId = await findClientId(page, clientName);
  await expectOk(
    await page.request.post(apiUrl(page, `/clients/${clientId}/plans`), {
      data: {
        plannedDate: '2099-12-31',
        splitTag: 'ноги',
        exercises: [{ exerciseId, sets: [toSetInput({ reps: 8, weightKg: 80 })] }]
      }
    })
  );
}

export async function addExerciseToPlanInOtherTab(page: Page, exerciseName: string, clientName: string): Promise<void> {
  const { id } = await findExercise(page, exerciseName);
  await createPlan(page, clientName, id);
}

/** Архивное упражнение в план не добавить: его возвращают, добавляют и снова архивируют. */
export async function addArchivedExerciseToPlanInOtherTab(
  page: Page,
  exerciseName: string,
  clientName: string
): Promise<void> {
  const { id } = await findExercise(page, exerciseName);
  await setArchived(page, id, false);
  await createPlan(page, clientName, id);
  await setArchived(page, id, true);
}

export async function deleteOnlyPlanInOtherTab(page: Page, clientName: string): Promise<void> {
  const clientId = await findClientId(page, clientName);
  const { plans } = await getJson<PlansListResponse>(page, `/clients/${clientId}/plans`);
  const [plan] = plans;
  if (plan === undefined || plans.length > 1) {
    throw new Error(`У клиента «${clientName}» ожидался один план, а их ${String(plans.length)}`);
  }

  await expectOk(await page.request.delete(apiUrl(page, `/clients/${clientId}/plans/${plan.id}`)));
}

const MEASURE_KINDS: Readonly<Record<string, MeasureKind>> = {
  Целое: 'integer',
  Дробное: 'decimal',
  'Время, мм:сс': 'time'
};

/** Своя мера заводится только вместе с упражнением: оно удаляется сразу, мера остаётся. */
export async function createCustomMeasureInOtherTab(page: Page, name: string, kindName: string): Promise<void> {
  const kind = MEASURE_KINDS[kindName];
  const response = await expectOk(
    await page.request.post(apiUrl(page, '/exercises'), {
      data: { name: 'Упражнение другой вкладки', measures: [{ name, kind }] }
    })
  );
  const { exercise } = (await response.json()) as ExerciseResponse;
  await expectOk(await page.request.delete(apiUrl(page, `/exercises/${exercise.id}`)));
}

/** Имеющиеся меры по названиям: «Вес, Повторы, Время». */
export async function setExerciseMeasuresInOtherTab(page: Page, exerciseName: string, names: string): Promise<void> {
  const { id, measures: current } = await findExercise(page, exerciseName);
  const measures = names.split(',').map(part => {
    const name = part.trim();
    const measure = [...readyMeasures, ...current].find(item => item.name === name);
    if (measure === undefined) {
      throw new Error(`Нет меры «${name}»`);
    }

    return { id: measure.id };
  });
  await expectOk(await page.request.patch(apiUrl(page, `/exercises/${id}`), { data: { measures } }));
}
