import Database from 'better-sqlite3';

import { getDbPath } from '../../../src/server/db/config';

type TableNameRow = {
  readonly name: string;
};

type CountRow = {
  readonly count: number;
};

/** Число строк каждой таблицы dev-БД, кроме служебных `sqlite_*`; БД открывается только на чтение. */
function countRows(dbPath: string): readonly (readonly [string, number])[] {
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    const tables = db
      .prepare<
        [],
        TableNameRow
      >(String.raw`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\_%' ESCAPE '\' ORDER BY name`)
      .all();

    return tables.map(({ name }) => {
      const row = db.prepare<[], CountRow>(`SELECT count(*) AS count FROM "${name.replaceAll('"', '""')}"`).get();
      return [name, row?.count ?? 0] as const;
    });
  } finally {
    db.close();
  }
}

try {
  for (const [name, count] of countRows(getDbPath())) {
    process.stdout.write(`${name} ${count}\n`);
  }
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
