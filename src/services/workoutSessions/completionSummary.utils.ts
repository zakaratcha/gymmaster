import { formatVolumeKg, formatWorkoutCount } from '../util/format.utils.ts';
import type {
  CompletionSummary,
  CompletionSummaryCountedExercise,
  CompletionSummaryExercise,
  CompletionSummaryInput,
  CompletionSummaryUnit,
  CompletionSummaryUnitCount,
  CompletionSummaryUnmarked
} from './completionSummary.models.ts';
import { calculateVolumeKg } from './workoutComparison.utils.ts';
import { countPendingSets } from './workoutSets.utils.ts';

const NO_PLAN = 'нет плана';
const SECONDS_IN_HOUR = 3600;
const MIN_UNIT_COUNT = 0.1;

function padTwoDigits(value: number): string {
  return `${value}`.padStart(2, '0');
}

function formatDuration(startedAt: string, now: number): string {
  const seconds = Math.floor(Math.max(0, now - Date.parse(startedAt)) / 1000);
  const minutes = Math.floor((seconds % SECONDS_IN_HOUR) / 60);
  if (seconds < SECONDS_IN_HOUR) {
    return `${padTwoDigits(minutes)}:${padTwoDigits(seconds % 60)}`;
  }

  return `${Math.floor(seconds / SECONDS_IN_HOUR)} ч ${padTwoDigits(minutes)} мин`;
}

function countSetsByExercise(exercises: readonly CompletionSummaryCountedExercise[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const exercise of exercises) {
    counts.set(exercise.exerciseId, (counts.get(exercise.exerciseId) ?? 0) + exercise.sets.length);
  }

  return counts;
}

/** Факт для процента и объёма — только выполненные подходы. */
function toDoneExercises(exercises: readonly CompletionSummaryExercise[]): CompletionSummaryExercise[] {
  return exercises.map(exercise => ({ ...exercise, sets: exercise.sets.filter(set => set.status === 'done') }));
}

function formatPlanCompletion(
  plan: CompletionSummaryInput['plan'],
  exercises: readonly CompletionSummaryExercise[]
): string {
  if (plan === null) {
    return NO_PLAN;
  }

  const planCounts = countSetsByExercise(plan.exercises);
  const factCounts = countSetsByExercise(exercises);
  let planned = 0;
  let done = 0;
  for (const [exerciseId, planCount] of planCounts) {
    planned += planCount;
    done += Math.min(factCounts.get(exerciseId) ?? 0, planCount);
  }

  if (planned === 0) {
    return NO_PLAN;
  }

  return `${Math.round((done / planned) * 100)}%`;
}

function countUnits(volumeKg: number, unit: CompletionSummaryUnit): CompletionSummaryUnitCount {
  return { unit, count: Number((volumeKg / unit.massKg).toFixed(1)) };
}

function pickUnitCount(
  volumeKg: number,
  units: readonly CompletionSummaryUnit[],
  random: number
): CompletionSummaryUnitCount | undefined {
  const suitable = units.map(unit => countUnits(volumeKg, unit)).filter(item => item.count >= MIN_UNIT_COUNT);
  return suitable[Math.floor(random * suitable.length)];
}

function formatUnitCount({ unit, count }: CompletionSummaryUnitCount): string {
  if (Number.isInteger(count)) {
    return formatWorkoutCount(count, unit.one, unit.few, unit.many);
  }

  const countText = String(count).replace('.', ',');
  return `${countText} ${unit.genitive}`;
}

function formatUnmarkedHint(exerciseNames: readonly string[]): string {
  const names = [...new Set(exerciseNames)];
  if (names.length === 0) {
    return 'Упражнения останутся в тренировке при любом выборе';
  }

  const question =
    names.length === 1
      ? 'Удалить это упражнение из тренировки или оставить пустым?'
      : 'Удалить эти упражнения из тренировки или оставить пустыми?';

  return `${names.join(', ')} — ни одного выполненного подхода. ${question}`;
}

function buildUnmarked({
  exercises,
  unmarkedExerciseNames
}: CompletionSummaryInput): CompletionSummaryUnmarked | undefined {
  const unmarkedCount = countPendingSets(exercises);
  if (unmarkedCount === 0) {
    return undefined;
  }

  return {
    text: `Не отмечено подходов: ${unmarkedCount} — после завершения они не войдут в факт`,
    hint: formatUnmarkedHint(unmarkedExerciseNames)
  };
}

export function buildCompletionSummary(input: CompletionSummaryInput): CompletionSummary {
  const doneExercises = toDoneExercises(input.exercises);
  const volumeKg = doneExercises.reduce((total, exercise) => total + calculateVolumeKg(exercise.sets), 0);
  const unmarked = buildUnmarked(input);
  const summary: CompletionSummary = {
    duration: formatDuration(input.startedAt, input.now),
    planCompletion: formatPlanCompletion(input.plan, doneExercises),
    volume: `${formatVolumeKg(volumeKg)} кг`,
    ...(unmarked === undefined ? {} : { unmarked })
  };

  if (volumeKg <= 0) {
    return summary;
  }

  const unitCount = pickUnitCount(volumeKg, input.units, input.random);
  return unitCount === undefined ? summary : { ...summary, phrase: `Это как ${formatUnitCount(unitCount)}` };
}
