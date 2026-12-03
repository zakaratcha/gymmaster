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

/** Запись журнала из строки лога; строка без префикса журнала — `undefined`. */
export function parseAuthJournalLine(line: string): AuthJournalRecord | undefined {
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
    .map(line => parseAuthJournalLine(line))
    .filter(record => record !== undefined);
}

export type AuthJournalFields = Readonly<Record<string, string | undefined>>;

/** Последняя из `records` запись с полями `fields`; `email: undefined` — запись без email. */
export function findLastAuthJournalRecord(
  records: readonly AuthJournalRecord[],
  fields: AuthJournalFields
): AuthJournalRecord | undefined {
  const matches = (entry: AuthJournalRecord['entry']): boolean =>
    Object.entries(fields).every(([name, value]) =>
      value === undefined ? !Object.hasOwn(entry, name) : entry[name] === value
    );
  let record: AuthJournalRecord | undefined;
  for (let index = records.length - 1; index >= 0 && record === undefined; index -= 1) {
    const candidate = records[index];
    if (candidate !== undefined && matches(candidate.entry)) {
      record = candidate;
    }
  }

  return record;
}

/**
 * Последняя запись журнала dev-сервера с полями `fields`.
 * Адрес сценария уникален, поэтому записи других сценариев и прогонов не совпадают.
 */
export function findAuthJournalRecord(fields: AuthJournalFields): AuthJournalRecord {
  const record = findLastAuthJournalRecord(readAuthJournal(), fields);
  if (record === undefined) {
    throw new Error(`В журнале ${JOURNAL_PATH} нет записи ${JSON.stringify(fields)}`);
  }

  return record;
}
