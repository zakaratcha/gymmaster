/** Отдых по умолчанию, с: для упражнения вне плана, тренировки без плана и упражнения плана без отдыха. */
export const WORKOUT_REST_DEFAULT_SECONDS = 90;

/** Отдых тренировки: момент окончания, мс эпохи. Нет записи — отдых не запускался. */
export type WorkoutRest = {
  readonly endsAt: number;
};

/** `idle` — отдых не запускался, `running` — идёт отсчёт, `due` — отдых истёк или пропущен («Пора»). */
export type WorkoutRestPhase = 'idle' | 'running' | 'due';

/** Источник длительности: отдых упражнения в плане или значение по умолчанию. */
export type WorkoutRestSource = 'plan' | 'default';

export type WorkoutRestDuration = {
  readonly seconds: number;
  readonly source: WorkoutRestSource;
};

/** Период обновления текущего времени, пока идёт хоть один отдых, мс. */
export const WORKOUT_REST_TICK_MS = 250;
