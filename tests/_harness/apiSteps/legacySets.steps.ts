import { type DataTable, Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { WorkoutSession } from '../../../src/services/workoutSessions/workoutSessions.models';
import {
  createLegacySetsDatabase,
  insertLegacyWorkout,
  type LegacySet,
  type LegacySetsDatabase,
  readLegacyActive,
  readLegacyCompleted
} from '../commands/productionServer/legacySetsDatabase';
import {
  prepareProductionServer,
  type ProductionServer,
  startProductionServer
} from '../commands/productionServer/productionServer';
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

function requireLegacy(this: ApiWorld): { readonly server: ProductionServer; readonly legacy: LegacySetsDatabase } {
  if (this.productionServer === undefined || this.legacySetsDatabase === undefined) {
    throw new Error('База до появления состояний подходов не создана');
  }

  return { server: this.productionServer, legacy: this.legacySetsDatabase };
}

async function startOnLegacyDatabase(this: ApiWorld): Promise<ProductionServer> {
  const { server } = requireLegacy.call(this);
  const start = await startProductionServer(server, { GYMMASTER_COOKIE_SECURE: 'false' });
  if (start.status !== 'listening') {
    throw new Error(`Прод-сервер завершился с кодом ${String(start.code)}:\n${server.output.join('\n')}`);
  }

  return server;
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
    const { server, legacy } = requireLegacy.call(this);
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
    const { server, legacy } = requireLegacy.call(this);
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
    const server = await startOnLegacyDatabase.call(this);
    this.legacySetsResponses = await readLegacyCompleted(server, requireLegacy.call(this).legacy);
  }
);

When(
  'сервер запускается на этой базе и тренер запрашивает активную тренировку через API',
  async function (this: ApiWorld) {
    const server = await startOnLegacyDatabase.call(this);
    this.legacySetsResponses = await readLegacyActive(server, requireLegacy.call(this).legacy);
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
    const sessionId = requireLegacy.call(this).legacy.completedSession?.sessionId;
    const summary = this.legacySetsResponses?.completedList?.workoutSessions.find(item => item.id === sessionId);
    expect(summary).toMatchObject({ exerciseCount: 1, setCount, volumeKg });
  }
);
