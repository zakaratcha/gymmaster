import { type INestApplicationContext, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { DatabaseModule } from '../db/database.module.ts';
import { TrainersModule } from './trainers.module.ts';

@Module({ imports: [DatabaseModule, TrainersModule] })
class TrainersContextModule {}

/**
 * Сервисы учёток без HTTP: команды `admin:*` и тестовая обвязка. БД открывается при создании контекста, поэтому
 * вызывающий создаёт его после того, как задан путь к БД, и сам закрывает.
 */
export async function createTrainersContext(): Promise<INestApplicationContext> {
  return await NestFactory.createApplicationContext(TrainersContextModule, {
    logger: ['error', 'fatal'],
    abortOnError: false
  });
}
