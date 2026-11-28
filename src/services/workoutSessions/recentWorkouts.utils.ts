import { toSplitTagKey } from '../splitTags/splitTags.utils.ts';
import { formatVolumeKg, formatWorkoutCount } from '../util/format.utils.ts';
import type { CompletedWorkoutSessionSummary } from './workoutSessions.models.ts';

export function collectSplitTagOptions(sessions: readonly CompletedWorkoutSessionSummary[]): readonly string[] {
  const options = new Map<string, string>();
  for (const session of sessions) {
    const key = toSplitTagKey(session.splitTag);
    if (!options.has(key)) {
      options.set(key, session.splitTag);
    }
  }

  return [...options.values()];
}

export function formatCompletedWorkoutSummary(session: CompletedWorkoutSessionSummary): string {
  return [
    formatWorkoutCount(session.exerciseCount, 'упражнение', 'упражнения', 'упражнений'),
    formatWorkoutCount(session.setCount, 'подход', 'подхода', 'подходов'),
    `${formatVolumeKg(session.volumeKg)} кг`
  ].join(' · ');
}
