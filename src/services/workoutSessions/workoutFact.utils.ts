import { ApiError } from '../api/api.models.ts';
import type {
  AutosaveBody,
  ConfirmedSet,
  ConfirmedSets,
  DraftExercise,
  DraftSet,
  DraftSetField,
  DraftsValidation,
  InvalidSet,
  NewSetKey,
  SaveError,
  SaveStatus,
  SaveStatusInput,
  WorkoutFactExerciseInput,
  WorkoutFactPayload,
  WorkoutFactSetInput
} from './workoutFact.models.ts';
import type { WorkoutSession } from './workoutSessions.models.ts';

const SAVE_FAILED_MESSAGE = 'Не удалось сохранить факт тренировки';
const RETRY_BASE_DELAY_MS = 2000;
const RETRY_MAX_DELAY_MS = 30_000;

const AUTOSAVE_REASONS: Readonly<Record<DraftSetField, string>> = {
  reps: 'повторы должны быть положительным целым числом',
  weightKg: 'вес должен быть неотрицательным числом'
};

export function toDraftExercises(session: WorkoutSession): DraftExercise[] {
  return session.exercises.map(exercise => ({
    exerciseId: exercise.exerciseId,
    exerciseName: exercise.exerciseName,
    sets: exercise.sets.map(set => ({
      key: set.id,
      id: set.id,
      reps: `${set.reps}`,
      weightKg: `${set.weightKg}`,
      status: set.status,
      target: set.target
    }))
  }));
}

export function toConfirmedSets(session: WorkoutSession): Map<string, ConfirmedSet> {
  const confirmed = new Map<string, ConfirmedSet>();
  for (const exercise of session.exercises) {
    for (const set of exercise.sets) {
      confirmed.set(set.id, { reps: set.reps, weightKg: set.weightKg, status: set.status });
    }
  }

  return confirmed;
}

/** Факт тренировки с сервера в виде тела сохранения: с ним сравнивается следующее тело. */
export function toSessionPayload(session: WorkoutSession): WorkoutFactPayload {
  return {
    exercises: session.exercises.map(exercise => ({
      exerciseId: exercise.exerciseId,
      sets: exercise.sets.map(set => ({ id: set.id, reps: set.reps, weightKg: set.weightKg, status: set.status }))
    }))
  };
}

/** Новый подход, в котором ещё ничего не введено: не заполнен, а не ошибочен. */
export function isBlankNewSet(set: DraftSet): boolean {
  return set.id === undefined && set.reps.trim().length === 0 && set.weightKg.trim().length === 0;
}

/** Черновик без незаполненных новых подходов — для копии в браузере. */
export function stripBlankNewSets(drafts: readonly DraftExercise[]): DraftExercise[] {
  return drafts.map(draft => ({ ...draft, sets: draft.sets.filter(set => !isBlankNewSet(set)) }));
}

function invalidFields(set: DraftSet): DraftSetField[] {
  const fields: DraftSetField[] = [];
  const repsValue = set.reps.trim();
  const reps = Number(repsValue);
  if (repsValue.length === 0 || !Number.isInteger(reps) || reps <= 0) {
    fields.push('reps');
  }

  const weightValue = set.weightKg.trim();
  const weightKg = Number(weightValue);
  if (weightValue.length === 0 || !Number.isFinite(weightKg) || weightKg < 0) {
    fields.push('weightKg');
  }

  return fields;
}

function toSetInput(set: DraftSet): WorkoutFactSetInput {
  const values = { reps: Number(set.reps.trim()), weightKg: Number(set.weightKg.trim()), status: set.status };
  return set.id === undefined ? values : { id: set.id, ...values };
}

// Некорректный подход с `id` остаётся на сервере в последнем подтверждённом виде.
function confirmedSetInput(set: DraftSet, confirmed: ConfirmedSets): WorkoutFactSetInput | undefined {
  const saved = set.id === undefined ? undefined : confirmed.get(set.id);
  return set.id === undefined || saved === undefined
    ? undefined
    : { id: set.id, reps: saved.reps, weightKg: saved.weightKg, status: saved.status };
}

// Подход в теле автосохранения (нет — пропускается) и его некорректные поля.
function autosaveSet(
  set: DraftSet,
  confirmed: ConfirmedSets
): { readonly input?: WorkoutFactSetInput; readonly fields: readonly DraftSetField[] } {
  if (isBlankNewSet(set)) {
    return { fields: [] };
  }

  const fields = invalidFields(set);
  const input = fields.length > 0 ? confirmedSetInput(set, confirmed) : toSetInput(set);
  return input === undefined ? { fields } : { input, fields };
}

/**
 * Тело автосохранения: некорректный подход с `id` уходит последним подтверждённым видом,
 * некорректный новый и незаполненный новый подходы пропускаются.
 */
export function buildAutosavePayload(drafts: readonly DraftExercise[], confirmed: ConfirmedSets): AutosaveBody {
  const exercises: WorkoutFactExerciseInput[] = [];
  const newSetKeys: NewSetKey[] = [];
  const invalidKeys: Record<string, readonly DraftSetField[]> = {};
  let firstInvalid: InvalidSet | undefined;

  for (const [exercisePosition, draft] of drafts.entries()) {
    const sets: WorkoutFactSetInput[] = [];
    for (const [setPosition, set] of draft.sets.entries()) {
      const { input, fields } = autosaveSet(set, confirmed);
      const [reason] = fields;
      if (reason !== undefined) {
        invalidKeys[set.key] = fields;
        firstInvalid ??= { exercisePosition, setPosition, exerciseName: draft.exerciseName, reason };
      }
      if (input === undefined) {
        continue;
      }

      if (input.id === undefined) {
        newSetKeys.push({ exercisePosition: exercises.length, setPosition: sets.length, key: set.key });
      }
      sets.push(input);
    }
    exercises.push({ exerciseId: draft.exerciseId, sets });
  }

  return {
    payload: { exercises },
    newSetKeys,
    invalidKeys,
    ...(firstInvalid === undefined ? {} : { firstInvalid })
  };
}

/** Строгая проверка перед завершением: любой некорректный или незаполненный подход — ошибка. */
export function validateDrafts(drafts: readonly DraftExercise[]): DraftsValidation {
  const exercises: WorkoutFactExerciseInput[] = [];
  const newSetKeys: NewSetKey[] = [];

  for (const [exercisePosition, draft] of drafts.entries()) {
    const sets: WorkoutFactSetInput[] = [];
    for (const set of draft.sets) {
      const [reason] = invalidFields(set);
      if (reason === 'reps') {
        return {
          ok: false,
          error: `Повторы для «${draft.exerciseName}» должны быть положительным целым числом`,
          exercisePosition
        };
      }
      if (reason === 'weightKg') {
        return {
          ok: false,
          error: `Вес для «${draft.exerciseName}» должен быть неотрицательным числом`,
          exercisePosition
        };
      }

      if (set.id === undefined) {
        newSetKeys.push({ exercisePosition, setPosition: sets.length, key: set.key });
      }
      sets.push(toSetInput(set));
    }
    exercises.push({ exerciseId: draft.exerciseId, sets });
  }

  return { ok: true, payload: { exercises }, newSetKeys };
}

/** Повтор сохранения с устаревшими подходами снова упадёт: подсказываем перезагрузить тренировку. */
export function getRejectedFactsMessage(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || error.status !== 400 || typeof error.body !== 'object' || error.body === null) {
    return undefined;
  }

  const bodyError: unknown = Reflect.get(error.body, 'error');
  return typeof bodyError === 'string' && bodyError.length > 0
    ? `${bodyError}. Перезагрузите тренировку, чтобы получить актуальные подходы`
    : undefined;
}

/**
 * `id`, выданные сервером новым подходам, по позициям тела. Получают их подходы с теми же ключами
 * в актуальных `drafts`, если `id` у них ещё нет; значения полей не меняются.
 */
export function applySavedIds(
  drafts: DraftExercise[],
  newSetKeys: readonly NewSetKey[],
  session: WorkoutSession
): DraftExercise[] {
  const ids = new Map<string, string>();
  for (const { exercisePosition, setPosition, key } of newSetKeys) {
    const id = session.exercises[exercisePosition]?.sets[setPosition]?.id;
    if (id !== undefined) {
      ids.set(key, id);
    }
  }

  let changed = false;
  const next = drafts.map(draft => {
    let draftChanged = false;
    const sets = draft.sets.map(set => {
      const id = ids.get(set.key);
      if (id === undefined || set.id !== undefined) {
        return set;
      }

      draftChanged = true;
      return { ...set, id };
    });
    if (!draftChanged) {
      return draft;
    }

    changed = true;
    return { ...draft, sets };
  });

  return changed ? next : drafts;
}

export function classifySaveError(error: unknown): SaveError {
  if (!(error instanceof ApiError)) {
    return { reason: 'network' };
  }

  const { status } = error;
  if (status === 408 || status === 429 || status >= 500) {
    return { reason: 'network' };
  }
  if (status === 401 || status === 403) {
    return { reason: 'auth' };
  }
  if (status === 404) {
    return { reason: 'cancelled' };
  }
  if (status === 409) {
    return { reason: 'completed' };
  }
  if (status === 400) {
    return { reason: 'rejected', message: getRejectedFactsMessage(error) ?? SAVE_FAILED_MESSAGE, reloadable: true };
  }

  return { reason: 'rejected', message: SAVE_FAILED_MESSAGE, reloadable: false };
}

/** Интервал автоповтора: 2 → 4 → 8 → 16 → 30 → 30 с. `attempt` — номер повтора с нуля. */
export function retryDelay(attempt: number): number {
  return Math.min(RETRY_BASE_DELAY_MS * 2 ** Math.max(attempt, 0), RETRY_MAX_DELAY_MS);
}

function describeSaveError(error: SaveError): SaveStatus {
  switch (error.reason) {
    case 'cancelled': {
      return {
        kind: 'unsaved',
        text: 'Не сохранено: тренировка отменена',
        action: { kind: 'close', label: 'Закрыть вкладку' }
      };
    }
    case 'auth': {
      return {
        kind: 'unsaved',
        text: 'Не сохранено: нужно войти снова',
        action: { kind: 'login', label: 'Войти снова' }
      };
    }
    case 'completed': {
      return {
        kind: 'unsaved',
        text: 'Не сохранено: тренировка уже завершена',
        action: { kind: 'reload', label: 'Перезагрузить тренировку' }
      };
    }
    case 'rejected': {
      return {
        kind: 'unsaved',
        text: `Не сохранено: ${error.message}`,
        ...(error.reloadable ? { action: { kind: 'reload', label: 'Перезагрузить тренировку' } } : {})
      };
    }
    case 'network': {
      return {
        kind: 'unsaved',
        text: 'Не сохранено: нет связи с сервером. Повторим автоматически',
        action: { kind: 'retry', label: 'Повторить' }
      };
    }
  }
}

/** Состояние сохранения: отказ сервера, затем сбой связи, затем некорректный подход, затем ожидание. */
export function describeSaveStatus({ error, firstInvalid, pending }: SaveStatusInput): SaveStatus {
  if (error !== undefined) {
    return describeSaveError(error);
  }

  if (firstInvalid !== undefined) {
    return {
      kind: 'unsaved',
      text: `Не сохранено: «${firstInvalid.exerciseName}», подход ${firstInvalid.setPosition + 1} — ${AUTOSAVE_REASONS[firstInvalid.reason]}`
    };
  }

  return pending ? { kind: 'saving', text: 'Сохраняется…' } : { kind: 'saved', text: 'Сохранено' };
}
