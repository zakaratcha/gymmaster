import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';

import { ensureDbDirectory, getDbPath } from './config.ts';
import * as schema from './schema.ts';

/**
 * Соединение с БД процесса. Открывает его `open()` у точки входа, один раз на процесс; закрывает открывший.
 * Nest экземпляр не создаёт и не закрывает: его отдаёт `DatabaseModule.forRoot`.
 */
export class DatabaseService {
  readonly sqlite: Database.Database;
  readonly db: ReturnType<typeof drizzle<typeof schema>>;

  private constructor(sqlite: Database.Database) {
    this.sqlite = sqlite;
    this.db = drizzle(sqlite, { schema });
  }

  /** Открывает БД по `GYMMASTER_DB_PATH` (путь читается здесь, а не при импорте) и создаёт её каталог. */
  static open(): DatabaseService {
    const dbPath = getDbPath();
    ensureDbDirectory(dbPath);
    const sqlite = new Database(dbPath);
    sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('foreign_keys = ON');
    return new DatabaseService(sqlite);
  }

  close(): void {
    this.sqlite.close();
  }
}
