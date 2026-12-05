import { cleanExerciseName } from '../../services/exercises/exercises.utils.ts';
import { getSqlite } from '../db/client.ts';

type StoredExerciseName = { readonly id: string; readonly name: string };

/**
 * Приводит названия, сохранённые прежними версиями сервера, к виду `cleanExerciseName`.
 * Меняет только `name` и только там, где он отличается, поэтому повторный запуск ничего не пишет.
 */
export function normalizeStoredExerciseNames(): void {
  const sqlite = getSqlite();
  sqlite.transaction(() => {
    const rows = sqlite.prepare('SELECT id, name FROM exercises').all() as readonly StoredExerciseName[];
    const update = sqlite.prepare('UPDATE exercises SET name = ? WHERE id = ?');
    for (const row of rows) {
      const name = cleanExerciseName(row.name);
      if (name !== row.name) {
        update.run(name, row.id);
      }
    }
  })();
}
