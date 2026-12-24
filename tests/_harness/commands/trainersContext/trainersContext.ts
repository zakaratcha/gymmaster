import type { INestApplicationContext } from '@nestjs/common';

import { DatabaseService } from '../../../../src/server/db/database.service';
import { createTrainersContext } from '../../../../src/server/trainers/trainers.context';
import { TrainersService } from '../../../../src/server/trainers/trainers.service';

type Harness = {
  readonly database: DatabaseService;
  readonly context: Promise<INestApplicationContext>;
};

/** Одно соединение и один контекст Nest на нём на процесс Cucumber: создаются при первом обращении, закрывает `AfterAll`. */
let harness: Harness | undefined;

function getHarness(): Harness {
  if (harness === undefined) {
    const database = DatabaseService.open();
    harness = { database, context: createTrainersContext(database) };
  }
  return harness;
}

/** Сервис учёток из контекста обвязки. */
export async function harnessTrainersService(): Promise<TrainersService> {
  const current = await getHarness().context;
  return current.get(TrainersService);
}

/** Доступ к БД обвязки: то же соединение, что у сервиса учёток. */
export async function harnessDatabase(): Promise<DatabaseService> {
  const { database, context } = getHarness();
  await context;
  return database;
}

/**
 * Закрывает контекст, если он создался, затем БД — и тогда, когда создание контекста упало. Следующее обращение
 * откроет их заново.
 */
export async function closeTrainersContext(): Promise<void> {
  const current = harness;
  harness = undefined;
  if (current === undefined) {
    return;
  }

  try {
    const context = await current.context;
    await context.close();
  } finally {
    current.database.close();
  }
}
