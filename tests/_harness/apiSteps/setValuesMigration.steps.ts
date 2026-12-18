import { type DataTable, Given, When } from '@cucumber/cucumber';

import type { WorkoutSessionSetStatus } from '../../../src/services/workoutSessions/workoutSessions.models';
import { startOnLegacyDatabase } from '../commands/productionServer/legacySetsDatabase';
import {
  prepareProductionServer,
  type ProductionServer,
  restartProductionServer
} from '../commands/productionServer/productionServer';
import {
  type ColumnSet,
  createSetColumnsDatabase,
  insertColumnPlan,
  insertColumnWorkout,
  insertExerciseWithMeasures,
  readSetColumnsResponses,
  type SetColumnsDatabase,
  updateColumnPlan
} from '../commands/productionServer/setColumnsDatabase';
import { parseWeightRepsSet } from '../utils/setValues';
import type { ApiWorld } from '../world.api';

function requireDatabase(this: ApiWorld): { readonly server: ProductionServer; readonly database: SetColumnsDatabase } {
  if (this.productionServer === undefined || this.setColumnsDatabase === undefined) {
    throw new Error('База прежней версии не создана');
  }

  return { server: this.productionServer, database: this.setColumnsDatabase };
}

/** Строки «упражнение | подход | состояние | цель»; без столбца цели или с «—» подход без цели. */
function parseColumnSets(table: DataTable): ColumnSet[] {
  return table
    .hashes()
    .map(({ упражнение: exerciseName = '', подход: set = '', состояние: status = 'done', цель: target = '—' }) => ({
      exerciseName,
      set: parseWeightRepsSet(set),
      status: status as WorkoutSessionSetStatus,
      target: target === '—' ? null : parseWeightRepsSet(target)
    }));
}

async function readResponses(this: ApiWorld): Promise<void> {
  const { server, database } = requireDatabase.call(this);
  const { plan, active, completed } = await readSetColumnsResponses(server, database);
  this.plan = plan;
  this.workoutSession = active ?? undefined;
  this.latestCompletedSession = completed;
}

Given('база создана сервером до появления значений по мерам', async function (this: ApiWorld) {
  this.productionServer ??= await prepareProductionServer();
  this.setColumnsDatabase = await createSetColumnsDatabase(this.productionServer);
});

Given('в ней есть упражнения с готовыми мерами:', function (this: ApiWorld, table: DataTable) {
  const { server, database } = requireDatabase.call(this);
  for (const { упражнение: name = '', меры: measures = '' } of table.hashes()) {
    insertExerciseWithMeasures(server, database, name, measures.split(', '));
  }
});

Given('в ней есть план с подходами:', function (this: ApiWorld, table: DataTable) {
  const { server, database } = requireDatabase.call(this);
  insertColumnPlan(server, database, parseColumnSets(table));
});

Given('в ней есть завершённая тренировка с подходами:', function (this: ApiWorld, table: DataTable) {
  const { server, database } = requireDatabase.call(this);
  insertColumnWorkout(server, database, 'completed', parseColumnSets(table));
});

Given('в ней начата с этого плана тренировка с подходами:', function (this: ApiWorld, table: DataTable) {
  const { server, database } = requireDatabase.call(this);
  insertColumnWorkout(server, database, 'in_progress', parseColumnSets(table));
});

Given(
  'сервер запущен на этой базе, и тренер записал через API в план подход {string} с временем {int}',
  async function (this: ApiWorld, exerciseName: string, seconds: number) {
    const { server, database } = requireDatabase.call(this);
    await startOnLegacyDatabase(server);
    await updateColumnPlan(server, database, exerciseName, [{ measureId: 'time', value: seconds }]);
  }
);

When(
  'сервер запускается на этой базе и тренер запрашивает план и тренировки через API',
  async function (this: ApiWorld) {
    await startOnLegacyDatabase(requireDatabase.call(this).server);
    await readResponses.call(this);
  }
);

When(
  'сервер перезапускается на этой базе и тренер запрашивает план и тренировки через API',
  async function (this: ApiWorld) {
    await restartProductionServer(requireDatabase.call(this).server, { GYMMASTER_COOKIE_SECURE: 'false' });
    await readResponses.call(this);
  }
);
