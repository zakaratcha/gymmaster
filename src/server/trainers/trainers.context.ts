import { type DynamicModule, type INestApplicationContext, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { DEFAULT_AUTH_SETTINGS } from '../auth/authSettings.models.ts';
import { AuthSettingsModule } from '../auth/authSettings.module.ts';
import { DatabaseModule } from '../db/database.module.ts';
import type { DatabaseService } from '../db/database.service.ts';
import { TrainersModule } from './trainers.module.ts';

@Module({ imports: [TrainersModule] })
class TrainersContextModule {
  /** Настройки входа по умолчанию: окружение не читается, файла журнала нет. */
  static forRoot(database: DatabaseService): DynamicModule {
    return {
      module: TrainersContextModule,
      imports: [DatabaseModule.forRoot(database), AuthSettingsModule.forRoot(DEFAULT_AUTH_SETTINGS)]
    };
  }
}

/**
 * Сервисы учёток без HTTP: команды `admin:*` и тестовая обвязка. Контекст работает на переданном соединении и не
 * закрывает его: вызывающий закрывает сначала контекст, затем БД.
 */
export async function createTrainersContext(database: DatabaseService): Promise<INestApplicationContext> {
  return await NestFactory.createApplicationContext(TrainersContextModule.forRoot(database), {
    logger: ['error', 'fatal'],
    abortOnError: false
  });
}
