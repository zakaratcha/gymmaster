import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { formatSessionDate } from '../../../../src/services/util/format.utils';
import type {
  CompletedWorkoutSessionSummary,
  WorkoutSession
} from '../../../../src/services/workoutSessions/workoutSessions.models';
import { findClientByName } from '../../commands/clients/findClientByName';
import { createExercise } from '../../commands/exercises/createExercise';
import { listExercisesAsAdmin } from '../../commands/exercises/listExercises';
import {
  completeWorkoutSession,
  createWorkoutSession,
  updateWorkoutSession
} from '../../commands/workoutSessions/workoutSessions';
import { ClientsPage } from '../../pages/Clients/Clients.page';
import { toSetInput } from '../../utils/setValues';
import type { CustomWorld } from '../../world';
import { ClientHubBlock } from '../ClientHub/ClientHub.block';
import { ClientsBlock } from '../Clients/Clients.block';
import { WorkoutSessionBlock } from '../WorkoutSession/WorkoutSession.block';
import { RecentWorkoutsBlock } from './RecentWorkouts.block';

function parseList(value: string): readonly string[] {
  return value.split(',').map(item => item.trim());
}

async function requireExerciseId(name: string): Promise<string> {
  const response = await listExercisesAsAdmin();
  const exercise = response.exercises.find(item => item.name === name && item.archivedAt === undefined);

  if (exercise !== undefined) {
    return exercise.id;
  }

  const created = await createExercise({ name });
  return created.id;
}

function parseSetGroup(value: string): { readonly reps: number; readonly weightKg: number }[] {
  const match = /^(?<count>\d+)×(?<reps>\d+)@(?<weight>\d+(?:\.\d+)?)$/.exec(value.trim());
  if (match?.groups?.count === undefined || match.groups.reps === undefined || match.groups.weight === undefined) {
    throw new Error(`Некорректная группа подходов «${value}»`);
  }

  const set = { reps: Number(match.groups.reps), weightKg: Number(match.groups.weight) };
  return Array.from({ length: Number(match.groups.count) }, () => set);
}

/** Дата «ДД.ММ.ГГГГ» → полдень UTC этого дня: дата не сдвигается в часовых поясах до ±11 часов. */
function toCompletedAt(date: string): string {
  const match = /^(?<day>\d{2})\.(?<month>\d{2})\.(?<year>\d{4})$/.exec(date.trim());
  if (match?.groups?.day === undefined || match.groups.month === undefined || match.groups.year === undefined) {
    throw new Error(`Некорректная дата «${date}»`);
  }

  return `${match.groups.year}-${match.groups.month}-${match.groups.day}T12:00:00.000Z`;
}

function toSummaries(table: DataTable): readonly CompletedWorkoutSessionSummary[] {
  return table.hashes().map((row, index) => ({
    id: `mock-session-${index + 1}`,
    splitTag: row['тег'] ?? '',
    completedAt: toCompletedAt(row['дата'] ?? ''),
    exerciseCount: 1,
    setCount: 1,
    volumeKg: 100
  }));
}

async function createCompletedSession(
  world: CustomWorld,
  clientName: string,
  splitTag: string,
  exercises: readonly { readonly name: string; readonly sets: string }[]
): Promise<void> {
  const client = await findClientByName(clientName);
  const created = await createWorkoutSession(client.id, { splitTag });
  if (exercises.length > 0) {
    const payload = [];
    for (const exercise of exercises) {
      payload.push({
        exerciseId: await requireExerciseId(exercise.name),
        sets: exercise.sets
          .split(',')
          .flatMap(group => parseSetGroup(group))
          .map(set => toSetInput(set))
      });
    }

    await updateWorkoutSession(client.id, created.workoutSession.id, { exercises: payload });
  }

  const completed = await completeWorkoutSession(client.id, created.workoutSession.id);
  world.completedWorkoutSessions = [...(world.completedWorkoutSessions ?? []), completed.workoutSession];
}

function requireCompletedSession(world: CustomWorld, splitTag: string): WorkoutSession {
  const sessions = (world.completedWorkoutSessions ?? []).filter(session => session.splitTag === splitTag);
  const [session] = sessions;
  if (session === undefined || sessions.length > 1) {
    throw new Error(`Ожидалась одна завершённая тренировка «${splitTag}», найдено ${sessions.length}`);
  }

  return session;
}

/** Id клиента берётся из адреса его карточки: после входа в браузере API-сессия администратора уже недействительна. */
async function readClientIdFromHub(world: CustomWorld, clientName: string): Promise<string> {
  await new ClientsPage(world.page).open();
  await new ClientsBlock(world.page).clickClientByName(clientName);
  await new ClientHubBlock(world.page).waitForReady();
  const clientId = /\/clients\/(?<id>[^/]+)$/.exec(new URL(world.page.url()).pathname)?.groups?.id;
  if (clientId === undefined) {
    throw new Error(`Не удалось определить id клиента «${clientName}» по адресу карточки`);
  }

  return decodeURIComponent(clientId);
}

async function openRecentWorkouts(world: CustomWorld, clientName: string): Promise<void> {
  await new RecentWorkoutsBlock(world.page).open(await readClientIdFromHub(world, clientName));
}

Given(
  'для клиента {string} создана завершённая тренировка без плана с тегом {string}',
  async function (this: CustomWorld, clientName: string, splitTag: string) {
    await createCompletedSession(this, clientName, splitTag, []);
  }
);

Given(
  'для клиента {string} создана завершённая тренировка без плана с тегом {string} и упражнениями:',
  async function (this: CustomWorld, clientName: string, splitTag: string, table: DataTable) {
    const exercises = table.hashes().map(row => ({ name: row['упражнение'] ?? '', sets: row['подходы'] ?? '' }));
    await createCompletedSession(this, clientName, splitTag, exercises);
  }
);

Given('я на экране последних тренировок клиента {string}', async function (this: CustomWorld, clientName: string) {
  await openRecentWorkouts(this, clientName);
});

Given('список последних тренировок подменён:', async function (this: CustomWorld, table: DataTable) {
  await new RecentWorkoutsBlock(this.page).mockList(undefined, toSummaries(table));
});

Given(
  'список последних тренировок с тегом {string} подменён:',
  async function (this: CustomWorld, splitTag: string, table: DataTable) {
    await new RecentWorkoutsBlock(this.page).mockList(splitTag, toSummaries(table));
  }
);

Given(
  'список последних тренировок с тегом {string} загружается пустым',
  async function (this: CustomWorld, splitTag: string) {
    await new RecentWorkoutsBlock(this.page).mockList(splitTag, []);
  }
);

Given('загрузка последних тренировок завершается ошибкой', async function (this: CustomWorld) {
  await new RecentWorkoutsBlock(this.page).failLoadsUntilRetry();
});

Given('загрузка последних тренировок задерживается', async function (this: CustomWorld) {
  await new RecentWorkoutsBlock(this.page).holdLoads();
});

Given(
  'загрузка последних тренировок с тегом {string} задерживается',
  async function (this: CustomWorld, splitTag: string) {
    await new RecentWorkoutsBlock(this.page).holdLoads(splitTag);
  }
);

When('я открываю «Последние тренировки» с карточки клиента', async function (this: CustomWorld) {
  await new ClientHubBlock(this.page).openRecentWorkouts();
  await new RecentWorkoutsBlock(this.page).waitForReady();
});

When('я открываю последние тренировки клиента {string}', async function (this: CustomWorld, clientName: string) {
  await openRecentWorkouts(this, clientName);
});

When(
  'я открываю последние тренировки клиента {string} без ожидания загрузки',
  async function (this: CustomWorld, clientName: string) {
    await new RecentWorkoutsBlock(this.page).openWithoutWaiting(await readClientIdFromHub(this, clientName));
  }
);

When('я выбираю в фильтре последних тренировок тег {string}', async function (this: CustomWorld, splitTag: string) {
  await new RecentWorkoutsBlock(this.page).selectTag(splitTag);
});

When(
  'я выбираю в фильтре последних тренировок тег {string} без ожидания загрузки',
  async function (this: CustomWorld, splitTag: string) {
    await new RecentWorkoutsBlock(this.page).selectTagWithoutWaiting(splitTag);
  }
);

When('я выбираю в фильтре последних тренировок «Все»', async function (this: CustomWorld) {
  await new RecentWorkoutsBlock(this.page).selectAll();
});

When(
  'загрузка последних тренировок с тегом {string} завершается',
  async function (this: CustomWorld, splitTag: string) {
    await new RecentWorkoutsBlock(this.page).releaseHeldLoads(splitTag);
  }
);

When('я выбираю строку последних тренировок с тегом {string}', async function (this: CustomWorld, splitTag: string) {
  await new RecentWorkoutsBlock(this.page).openRow(splitTag);
});

When('я повторяю загрузку последних тренировок', async function (this: CustomWorld) {
  await new RecentWorkoutsBlock(this.page).retry();
});

When('я нажимаю «Назад» на экране последних тренировок', async function (this: CustomWorld) {
  await new RecentWorkoutsBlock(this.page).clickBack();
});

Then('открыт экран «Последние тренировки»', async function (this: CustomWorld) {
  await expect(this.page).toHaveURL(/\/clients\/[^/]+\/workouts$/);
  await new RecentWorkoutsBlock(this.page).expectTitle('Последние тренировки');
});

Then(
  'экран последних тренировок показывает тренировки с тегами {string}',
  async function (this: CustomWorld, tags: string) {
    await new RecentWorkoutsBlock(this.page).expectRowTags(parseList(tags));
  }
);

Then('экран последних тренировок показывает тренировки от {string}', async function (this: CustomWorld, dates: string) {
  await new RecentWorkoutsBlock(this.page).expectRowDates(parseList(dates));
});

// Тренировка завершена в браузере: её дата сценарию неизвестна.
Then(
  'экран последних тренировок показывает одну тренировку {string} со сводкой {string}',
  async function (this: CustomWorld, splitTag: string, summary: string) {
    await new RecentWorkoutsBlock(this.page).expectRowSummary(splitTag, summary);
  }
);

Then(
  'экран последних тренировок показывает строку тренировки {string} со сводкой {string}',
  async function (this: CustomWorld, splitTag: string, summary: string) {
    const session = requireCompletedSession(this, splitTag);
    if (session.completedAt === undefined) {
      throw new Error(`Нет времени завершения тренировки «${splitTag}»`);
    }

    await new RecentWorkoutsBlock(this.page).expectRow(
      `${formatSessionDate(session.completedAt)} · ${splitTag} · ${summary}`
    );
  }
);

Then('фильтр последних тренировок предлагает пункты {string}', async function (this: CustomWorld, options: string) {
  await new RecentWorkoutsBlock(this.page).expectFilterOptions(parseList(options));
});

Then('экран последних тренировок показывает {string}', async function (this: CustomWorld, text: string) {
  await new RecentWorkoutsBlock(this.page).expectEmpty(text);
});

Then('экран последних тренировок показывает индикатор загрузки', async function (this: CustomWorld) {
  await new RecentWorkoutsBlock(this.page).expectLoading();
});

Then('открыта завершённая тренировка {string}', async function (this: CustomWorld, splitTag: string) {
  const session = requireCompletedSession(this, splitTag);
  await expect(this.page).toHaveURL(new RegExp(`/workouts/${session.clientId}/${session.id}$`));
  const block = new WorkoutSessionBlock(this.page);
  await block.waitForReady();
  await block.expectSplitTag(splitTag);
});
