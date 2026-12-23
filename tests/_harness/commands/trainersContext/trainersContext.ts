import type { INestApplicationContext } from '@nestjs/common';

import { DatabaseService } from '../../../../src/server/db/database.service';
import { createTrainersContext } from '../../../../src/server/trainers/trainers.context';
import { TrainersService } from '../../../../src/server/trainers/trainers.service';

/** Один контекст Nest на процесс Cucumber: создаётся при первом обращении, закрывает `AfterAll`. */
let context: Promise<INestApplicationContext> | undefined;

function getTrainersContext(): Promise<INestApplicationContext> {
  context ??= createTrainersContext();
  return context;
}

/** Сервис учёток из контекста обвязки. */
export async function harnessTrainersService(): Promise<TrainersService> {
  const current = await getTrainersContext();
  return current.get(TrainersService);
}

/** Доступ к БД из контекста обвязки: то же соединение, что у сервиса учёток. */
export async function harnessDatabase(): Promise<DatabaseService> {
  const current = await getTrainersContext();
  return current.get(DatabaseService);
}

/** Закрывает контекст, если он создавался, и забывает его: следующее обращение создаст новый. */
export async function closeTrainersContext(): Promise<void> {
  const pending = context;
  context = undefined;
  if (pending !== undefined) {
    const current = await pending;
    await current.close();
  }
}
