import type {
  ExerciseHistoryEntry,
  ExerciseHistorySet
} from '../../services/exerciseHistory/exerciseHistory.models.ts';
import type { SessionSetValues } from '../setValues/setValues.mapper.ts';

export type HistorySetRow = {
  readonly sessionId: string;
  readonly completedAt: string | null;
  readonly setId: string;
};

export function groupHistoryRows(
  rows: readonly HistorySetRow[],
  valuesBySet: ReadonlyMap<string, SessionSetValues>
): ExerciseHistoryEntry[] {
  const entries: { sessionId: string; completedAt: string; sets: ExerciseHistorySet[] }[] = [];

  for (const { sessionId, completedAt, setId } of rows) {
    if (completedAt === null) {
      continue;
    }

    const set = { values: valuesBySet.get(setId)?.values ?? [] };
    const current = entries.at(-1);
    if (current !== undefined && current.sessionId === sessionId) {
      current.sets.push(set);
      continue;
    }

    entries.push({ sessionId, completedAt, sets: [set] });
  }

  return entries;
}
