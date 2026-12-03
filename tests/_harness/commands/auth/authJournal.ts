import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const JOURNAL_PATH = path.join(ROOT, 'data', 'dev-auth-journal.log');
const PREFIX = 'auth-journal ';

export type AuthJournalRecord = {
  /** Исходная строка журнала. */
  readonly line: string;
  readonly entry: Readonly<Record<string, unknown>>;
};

function parseRecord(line: string): AuthJournalRecord | undefined {
  if (!line.startsWith(PREFIX)) {
    return undefined;
  }

  const entry: unknown = JSON.parse(line.slice(PREFIX.length));
  if (typeof entry !== 'object' || entry === null) {
    return undefined;
  }

  return { line, entry: entry as Record<string, unknown> };
}

/** Записи журнала dev-сервера из `data/dev-auth-journal.log`. */
export function readAuthJournal(): AuthJournalRecord[] {
  if (!existsSync(JOURNAL_PATH)) {
    return [];
  }

  return readFileSync(JOURNAL_PATH, 'utf8')
    .split('\n')
    .map(line => parseRecord(line))
    .filter(record => record !== undefined);
}

/**
 * Последняя запись с полями `fields`; `email: undefined` — запись без email.
 * Адрес сценария уникален, поэтому записи других сценариев и прогонов не совпадают.
 */
export function findAuthJournalRecord(fields: Readonly<Record<string, string | undefined>>): AuthJournalRecord {
  const matches = (entry: AuthJournalRecord['entry']): boolean =>
    Object.entries(fields).every(([name, value]) =>
      value === undefined ? !Object.hasOwn(entry, name) : entry[name] === value
    );
  const records = readAuthJournal();
  let record: AuthJournalRecord | undefined;
  for (let index = records.length - 1; index >= 0 && record === undefined; index -= 1) {
    const candidate = records[index];
    if (candidate !== undefined && matches(candidate.entry)) {
      record = candidate;
    }
  }

  if (record === undefined) {
    throw new Error(`В журнале ${JOURNAL_PATH} нет записи ${JSON.stringify(fields)}`);
  }

  return record;
}
