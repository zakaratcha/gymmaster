import fs from 'node:fs';
import path from 'node:path';
import { Inject, Injectable } from '@nestjs/common';

import type { AuthJournalEntry } from './authJournal.models.ts';
import { formatAuthJournalEntry } from './authJournal.utils.ts';
import { AUTH_SETTINGS, type AuthSettings } from './authSettings.models.ts';

/** Журнал входа: строка в лог процесса и, если задан файл в настройках, — копия в файл. */
@Injectable()
export class AuthJournalService {
  private readonly filePath: string | undefined;

  constructor(@Inject(AUTH_SETTINGS) settings: AuthSettings) {
    this.filePath = settings.journalFilePath;
    if (this.filePath !== undefined) {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    }
  }

  write(entry: AuthJournalEntry): void {
    const line = formatAuthJournalEntry(entry, new Date());
    console.warn(line);

    if (this.filePath !== undefined) {
      fs.appendFileSync(this.filePath, `${line}\n`);
    }
  }
}
