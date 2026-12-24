import { type DynamicModule, Module } from '@nestjs/common';

import { DatabaseService } from './database.service.ts';

/**
 * Соединение точки входа на всё приложение: глобальный модуль, который подключает корень (`AppModule.forRoot`,
 * контекст учёток). Без `forRoot` провайдера нет — сборка модуля падает, второе соединение не открывается.
 */
@Module({})
export class DatabaseModule {
  static forRoot(database: DatabaseService): DynamicModule {
    return {
      module: DatabaseModule,
      global: true,
      providers: [{ provide: DatabaseService, useValue: database }],
      exports: [DatabaseService]
    };
  }
}
