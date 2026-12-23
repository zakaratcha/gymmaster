import { randomUUID } from 'node:crypto';

import { authClient } from '../../../../src/services/auth/auth.client';
import type { LoginRequest } from '../../../../src/services/auth/auth.models';
import { clientsClient } from '../../../../src/services/clients/clients.client';
import { exercisesClient } from '../../../../src/services/exercises/exercises.client';
import type { CreateExerciseRequest, ExerciseResponse } from '../../../../src/services/exercises/exercises.models';
import { plansClient } from '../../../../src/services/plans/plans.client';
import type { CreatePlannedWorkoutRequest } from '../../../../src/services/plans/plans.models';
import { splitTagsClient } from '../../../../src/services/splitTags/splitTags.client';
import { adminTrainersClient } from '../../../../src/services/trainers/trainers.client';
import { workoutSessionsClient } from '../../../../src/services/workoutSessions/workoutSessions.client';
import { createScenarioTrainerEmail } from '../admin/scenarioTrainer';
import { getTestUser, type TestUsername } from '../auth/testUsers';
import { createUnusedCustomMeasureForTrainer } from '../exercises/customMeasures';
import { requestAs } from '../requestAs';

/** Запрос из таблицы маршрутов: заполнители пути заменены на id, тело собрано. */
export type PreparedRequest = {
  readonly method: string;
  readonly path: string;
  /** Нет тела — `undefined`. */
  readonly body?: unknown;
};

/** Данные, из которых собираются путь и тело: id заполнителей и учётные данные учётки запроса. */
export type RouteData = {
  /** Значение заполнителя пути, например id клиента для `клиент`. */
  placeholder(name: string): Promise<string>;
  credentials(): Promise<LoginRequest>;
};

/** Тела нет. */
export const NO_BODY = '—';

const SPLIT_TAG = 'Тег контракта';
const ACCOUNT_PASSWORD = 'contract-secret-1';

function exerciseName(): string {
  return `Упражнение контракта ${randomUUID()}`;
}

function planBody(exerciseId: string): CreatePlannedWorkoutRequest {
  return {
    plannedDate: '2099-12-31',
    splitTag: SPLIT_TAG,
    exercises: [
      {
        exerciseId,
        sets: [
          {
            values: [
              { measureId: 'weight', value: 60 },
              { measureId: 'reps', value: 8 }
            ]
          }
        ]
      }
    ]
  };
}

/** Минимальные валидные тела по имени из таблицы маршрутов. */
const BODIES: Readonly<Record<string, (data: RouteData) => unknown>> = {
  вход: async data => await data.credentials(),
  'вход с неверным паролем': async data => {
    const { email } = await data.credentials();
    return { email, password: 'wrong-password-1' };
  },
  'смена пароля': async data => {
    const { password } = await data.credentials();
    return { currentPassword: password, newPassword: 'contract-secret-2' };
  },
  клиент: () => ({ name: 'Клиент контракта' }),
  'изменение клиента': () => ({ name: 'Клиент контракта (изменён)' }),
  упражнение: () => ({ name: exerciseName() }),
  'изменение упражнения': () => ({ name: exerciseName() }),
  план: async data => planBody(await data.placeholder('упражнение')),
  'изменение плана': () => ({ splitTag: `${SPLIT_TAG} (изменён)` }),
  тег: () => ({ tag: 'Новый тег контракта' }),
  'новое имя тега': () => ({ tag: `${SPLIT_TAG} (переименован)` }),
  тренировка: () => ({ splitTag: SPLIT_TAG }),
  'изменение тренировки': () => ({ exercises: [] }),
  завершение: () => ({}),
  учётка: () => ({ email: createScenarioTrainerEmail(), password: ACCOUNT_PASSWORD }),
  'статус учётки': () => ({ status: 'blocked' }),
  'пароль учётки': () => ({ password: 'contract-secret-3' })
};

/** `"<метод> <путь>"` из таблицы маршрутов; путь — всё после первого пробела: в имени заполнителя бывает пробел. */
export function parseRoute(route: string): { readonly method: string; readonly path: string } {
  const [method = '', ...pathParts] = route.split(' ');
  const path = pathParts.join(' ');
  if (method === '' || !path.startsWith('/')) {
    throw new Error(`Ожидался маршрут вида "<метод> <путь>": ${route}`);
  }

  return { method, path };
}

async function fillPath(path: string, data: RouteData): Promise<string> {
  let filled = path;
  for (const name of PLACEHOLDERS) {
    if (filled.includes(`{${name}}`)) {
      filled = filled.replaceAll(`{${name}}`, encodeURIComponent(await data.placeholder(name)));
    }
  }

  if (filled.includes('{')) {
    throw new Error(`Неизвестный заполнитель в пути ${path}`);
  }

  return filled;
}

/** Собирает запрос маршрута: подставляет id заполнителей пути и тело по имени (`—` — без тела). */
export async function prepareRouteRequest(route: string, bodyName: string, data: RouteData): Promise<PreparedRequest> {
  const { method, path } = parseRoute(route);
  const filledPath = await fillPath(path, data);
  if (bodyName === NO_BODY) {
    return { method, path: filledPath };
  }

  const build = BODIES[bodyName];
  if (build === undefined) {
    throw new Error(`Нет тела «${bodyName}» в словаре тел`);
  }

  return { method, path: filledPath, body: await build(data) };
}

type PlaceholderFactory = (role: TestUsername, placeholder: (name: string) => Promise<string>) => Promise<string>;

/** Заполнители пути: каждый создаётся запросами `api` от роли, которая отправит запрос. */
const PLACEHOLDER_FACTORIES: Readonly<Record<string, PlaceholderFactory>> = {
  клиент: async role => {
    const { client } = await requestAs(role, clientsClient.create, { name: 'Клиент контракта' });
    return client.id;
  },
  упражнение: async role => {
    const { exercise } = await requestAs<ExerciseResponse, [CreateExerciseRequest]>(role, exercisesClient.create, {
      name: exerciseName()
    });
    return exercise.id;
  },
  план: async (role, placeholder) => {
    const clientId = await placeholder('клиент');
    const exerciseId = await placeholder('упражнение');
    const { plan } = await requestAs(role, plansClient.create, clientId, planBody(exerciseId));
    return plan.id;
  },
  тренировка: async (role, placeholder) => {
    const clientId = await placeholder('клиент');
    const { workoutSession } = await requestAs(role, workoutSessionsClient.create, clientId, { splitTag: SPLIT_TAG });
    return workoutSession.id;
  },
  тег: async (role, placeholder) => {
    await requestAs(role, splitTagsClient.add, await placeholder('клиент'), { tag: SPLIT_TAG });
    return SPLIT_TAG;
  },
  мера: async role => {
    if (role !== 'Тренер') {
      throw new Error('Своя мера готовится только для роли «Тренер»');
    }

    return await createUnusedCustomMeasureForTrainer({ name: `Мера контракта ${randomUUID()}`, kind: 'integer' });
  },
  учётка: async role => {
    const body = { email: createScenarioTrainerEmail(), password: ACCOUNT_PASSWORD };
    const { trainer } = await requestAs(role, adminTrainersClient.create, body);
    return trainer.id;
  },
  'своя учётка': async role => {
    const { trainer } = await requestAs(role, authClient.getCurrentUser);
    return trainer.id;
  }
};

const PLACEHOLDERS = Object.keys(PLACEHOLDER_FACTORIES);

/** Данные маршрута от учётки роли; каждый заполнитель создаётся один раз и только по требованию. */
export function roleRouteData(role: TestUsername): RouteData {
  const created = new Map<string, Promise<string>>();
  const placeholder = async (name: string): Promise<string> => {
    const known = created.get(name);
    if (known !== undefined) {
      return await known;
    }

    const factory = PLACEHOLDER_FACTORIES[name];
    if (factory === undefined) {
      throw new Error(`Неизвестный заполнитель {${name}}`);
    }

    const value = factory(role, placeholder);
    created.set(name, value);
    return await value;
  };

  return { placeholder, credentials: async () => await getTestUser(role) };
}
