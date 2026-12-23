import { Injectable } from '@nestjs/common';

import { getDb, getSqlite } from './client.ts';

/** Доступ к БД для провайдеров Nest: то же соединение, что у старых маршрутов. */
@Injectable()
export class DatabaseService {
  readonly db = getDb();
  readonly sqlite = getSqlite();
}
