import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { WorkoutSession } from '../../../src/services/workoutSessions/workoutSessions.models';
import {
  createLegacySetsDatabase,
  insertLegacyWorkout,
  type LegacySet,
  readLegacyActive,
  readLegacyCompleted,
  requireLegacyDatabase,
  startOnLegacyDatabase
} from '../commands/productionServer/legacySetsDatabase';
import { prepareProductionServer } from '../commands/productionServer/productionServer';
import type { ApiWorld } from '../world.api';

function parseSets(value: string): LegacySet[] {
  return value.split(',').map(part => {
    const match = /^(?<reps>\d+)×(?<weight>\d+(?:\.\d+)?)$/.exec(part.trim());
    if (match?.groups?.reps === undefined || match.groups.weight === undefined) {
      throw new Error(`Некорректный подход «${part}»`);
    }

    return { reps: Number(match.groups.reps), weightKg: Number(match.groups.weight) };
  });
}

function expectSets(session: WorkoutSession | null | undefined, exerciseName: string, table: DataTable): void {
  const exercise = session?.exercises.find(item => item.exerciseName === exerciseName);
  expect(exercise).toBeDefined();
  expect(
    exercise?.sets.map(set => ({
      подход: `${set.reps}×${set.weightKg}`,
      состояние: set.status,
      цель: set.target === null ? '—' : `${set.target.reps}×${set.target.weightKg}`
    }))
  ).toEqual(table.hashes());
}

Given('база создана сервером до появления состояний подходов', async function (this: ApiWorld) {
  this.productionServer ??= await prepareProductionServer();
  this.legacySetsDatabase = await createLegacySetsDatabase(this.productionServer);
});

Given(
  'в ней у клиента есть завершённая тренировка с подходами {string} {string}',
  function (this: ApiWorld, exerciseName: string, setsText: string) {
    const { server, legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
    legacy.completedSession = insertLegacyWorkout(server, legacy, {
      clientName: 'Анна',
      status: 'completed',
      exerciseName,
      sets: parseSets(setsText)
    });
  }
);

Given(
  'в ней у клиента есть тренировка в процессе с подходами {string} {string}',
  function (this: ApiWorld, exerciseName: string, setsText: string) {
    const { server, legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
    legacy.activeSession = insertLegacyWorkout(server, legacy, {
      clientName: 'Борис',
      status: 'in_progress',
      exerciseName,
      sets: parseSets(setsText)
    });
  }
);

When(
  'сервер запускается на этой базе и тренер запрашивает завершённую тренировку через API',
  async function (this: ApiWorld) {
    const { server, legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
    await startOnLegacyDatabase(server);
    this.legacySetsResponses = await readLegacyCompleted(server, legacy);
  }
);

When(
  'сервер запускается на этой базе и тренер запрашивает активную тренировку через API',
  async function (this: ApiWorld) {
    const { server, legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
    await startOnLegacyDatabase(server);
    this.legacySetsResponses = await readLegacyActive(server, legacy);
  }
);

Then(
  'подходы {string} завершённой тренировки из базы:',
  function (this: ApiWorld, exerciseName: string, table: DataTable) {
    expectSets(this.legacySetsResponses?.completed?.workoutSession, exerciseName, table);
  }
);

Then(
  'подходы {string} активной тренировки из базы:',
  function (this: ApiWorld, exerciseName: string, table: DataTable) {
    const session = this.legacySetsResponses?.active?.workoutSession;
    expect(session?.status).toBe('in_progress');
    expectSets(session, exerciseName, table);
  }
);

Then(
  'сводка тренировки из базы в списке завершённых — подходов {int}, объём {float} кг',
  function (this: ApiWorld, setCount: number, volumeKg: number) {
    const { legacy } = requireLegacyDatabase(this.productionServer, this.legacySetsDatabase);
    const sessionId = legacy.completedSession?.sessionId;
    const summary = this.legacySetsResponses?.completedList?.workoutSessions.find(item => item.id === sessionId);
    expect(summary).toMatchObject({ exerciseCount: 1, setCount, volumeKg });
  }
);
