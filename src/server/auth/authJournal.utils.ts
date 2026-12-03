import { AUTH_JOURNAL_PREFIX, type AuthJournalEntry } from './authJournal.models.ts';

/** Одна строка журнала: префикс и JSON без переводов строк. */
export function formatAuthJournalEntry(entry: AuthJournalEntry, now: Date): string {
  return AUTH_JOURNAL_PREFIX + JSON.stringify({ time: now.toISOString(), ...entry });
}
