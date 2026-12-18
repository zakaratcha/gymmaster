import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import type { DraftValues } from '../setValues/setValues.models.ts';
import type {
  WorkoutSessionSet,
  WorkoutSessionSetInput,
  WorkoutSessionSetStatus,
  WorkoutSessionSetTarget
} from './workoutSessions.models.ts';

/** Задержка сохранения ввода с клавиатуры, мс. */
export const WORKOUT_FACT_TYPING_DELAY_MS = 1000;

/** `id` меры, значение которой хранит поле. */
export type DraftSetField = Measure['id'];

export type DraftSet = {
  /** Клиентский ключ: у подхода с сервера — его `id`, у нового — сгенерированный. */
  readonly key: string;
  // Нет у подхода, ещё не сохранённого на сервере.
  readonly id?: string;
  /** Значения всех мер упражнения, в том числе без поля в интерфейсе. */
  readonly values: DraftValues;
  readonly status: WorkoutSessionSetStatus;
  readonly target: WorkoutSessionSetTarget | null;
};

export type DraftExercise = {
  readonly exerciseId: string;
  readonly exerciseName: string;
  /** Меры упражнения, известные вкладке. */
  readonly measures: readonly Measure[];
  readonly sets: DraftSet[];
};

/** `typing` — ввод в поле, сохраняется после паузы; `immediate` — остальные изменения, сохраняются сразу. */
export type DraftsChangeMode = 'typing' | 'immediate';

/** Последнее подтверждённое сервером значение подхода. */
export type ConfirmedSet = Pick<WorkoutSessionSet, 'values' | 'status'>;

/** Подтверждённые подходы по `id`. */
export type ConfirmedSets = ReadonlyMap<string, ConfirmedSet>;

/** Новый подход тела сохранения: позиция в теле и клиентский ключ. */
export type NewSetKey = {
  readonly exercisePosition: number;
  readonly setPosition: number;
  readonly key: string;
};

/** Первый по порядку некорректный подход: позиции в `drafts` и его первая некорректная мера. */
export type InvalidSet = {
  readonly exercisePosition: number;
  readonly setPosition: number;
  readonly exerciseName: string;
  readonly measure: Measure;
};

/** Подход в теле сохранения факта: состояние отправляется всегда. */
export type WorkoutFactSetInput = WorkoutSessionSetInput & {
  readonly status: WorkoutSessionSetStatus;
};

export type WorkoutFactExerciseInput = {
  readonly exerciseId: string;
  readonly sets: readonly WorkoutFactSetInput[];
};

export type WorkoutFactPayload = {
  readonly exercises: readonly WorkoutFactExerciseInput[];
};

/** Тело сохранения и ключи подходов, ушедших без `id`. */
export type WorkoutFactBody = {
  readonly payload: WorkoutFactPayload;
  readonly newSetKeys: readonly NewSetKey[];
};

export type AutosaveBody = WorkoutFactBody & {
  readonly firstInvalid?: InvalidSet;
  /** Некорректные поля по ключу подхода. */
  readonly invalidKeys: Readonly<Record<string, readonly DraftSetField[]>>;
};

export type DraftsValidation =
  | ({ readonly ok: true } & WorkoutFactBody)
  | { readonly ok: false; readonly error: string; readonly exercisePosition: number };

/**
 * Причина неудачного сохранения:
 * `network` — сбой связи или сервера, `auth` — вход больше не действует,
 * `rejected` — отказ по существу, `cancelled` — тренировка отменена, `completed` — тренировка завершена.
 */
export type SaveErrorReason = 'network' | 'auth' | 'rejected' | 'cancelled' | 'completed';

export type SaveError =
  | { readonly reason: 'network' | 'auth' | 'cancelled' | 'completed' }
  | {
      readonly reason: 'rejected';
      readonly message: string;
      /** Отказ 400: помогает перезагрузка тренировки. */
      readonly reloadable: boolean;
    };

export type SaveStatusActionKind = 'retry' | 'reload' | 'close' | 'login';

export type SaveStatusAction = {
  readonly kind: SaveStatusActionKind;
  readonly label: string;
};

export type SaveStatusKind = 'saved' | 'saving' | 'unsaved';

export type SaveStatus = {
  readonly kind: SaveStatusKind;
  readonly text: string;
  readonly action?: SaveStatusAction;
};

export type SaveStatusInput = {
  readonly error?: SaveError;
  readonly firstInvalid?: InvalidSet;
  /** Есть изменения, ещё не подтверждённые и не отклонённые сервером. */
  readonly pending: boolean;
};

/** Копия несохранённого в `sessionStorage`. */
export type WorkoutFactBackup = {
  readonly drafts: readonly DraftExercise[];
};
