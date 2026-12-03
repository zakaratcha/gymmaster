import fs from 'node:fs';
import path from 'node:path';

import type { AuthJournalConfig, AuthJournalEntry } from './authJournal.models.ts';
import { formatAuthJournalEntry } from './authJournal.utils.ts';

let journalFilePath: string | undefined;

/** Задаёт файл-копию журнала; без файла журнал пишется только в лог процесса. */
export function configureAuthJournal({ filePath }: AuthJournalConfig): void {
  if (filePath !== undefined) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
  }

  journalFilePath = filePath;
}

export function writeAuthJournal(entry: AuthJournalEntry): void {
  const line = formatAuthJournalEntry(entry, new Date());
  console.warn(line);

  if (journalFilePath !== undefined) {
    fs.appendFileSync(journalFilePath, `${line}\n`);
  }
}
