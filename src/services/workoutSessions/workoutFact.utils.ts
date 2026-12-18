import { ApiError } from '../api/api.models.ts';
import type { Measure } from '../exercises/exerciseMeasures.models.ts';
import type { DraftValues } from '../setValues/setValues.models.ts';
import {
  alignSetValues,
  describeInvalidValue,
  isMeasureValueValid,
  listFieldMeasures,
  listUnsupportedMeasures,
  parseDraftValue,
  toDraftValues,
  toSetValueInputs
} from '../setValues/setValues.utils.ts';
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
import type { WorkoutSession, WorkoutSessionSet } from './workoutSessions.models.ts';

const SAVE_FAILED_MESSAGE = 'Не удалось сохранить факт тренировки';
const RETRY_BASE_DELAY_MS = 2000;
const RETRY_MAX_DELAY_MS = 30_000;

/** Причина в состоянии сохранения; у меры без поля — `describeUnsupported`. */
const AUTOSAVE_REASONS: Readonly<Record<string, string>> = {
  reps: 'повторы должны быть положительным целым числом',
  weight: 'вес должен быть неотрицательным числом'
};

/** Меры по `id` упражнения. */
type MeasuresByExercise = ReadonlyMap<string, readonly Measure[]>;

export function toDraftExercises(session: WorkoutSession): DraftExercise[] {
  return session.exercises.map(({ exerciseId, exerciseName, measures, sets }) => ({
    exerciseId,
    exerciseName,
    measures,
    sets: sets.map(({ id, values, status, target }) => ({ key: id, id, values: toDraftValues(values), status, target }))
  }));
}

export function toConfirmedSets(session: WorkoutSession): Map<string, ConfirmedSet> {
  return new Map(
    session.exercises.flatMap(({ sets }) => sets.map(({ id, values, status }) => [id, { values, status }] as const))
  );
}

function toConfirmedInput(id: string, { values, status }: ConfirmedSet): WorkoutFactSetInput {
  return { id, values: values.map(({ measure, value }) => ({ measureId: measure.id, value })), status };
}

/** Факт тренировки с сервера в виде тела сохранения: с ним сравнивается следующее тело. */
export function toSessionPayload(session: WorkoutSession): WorkoutFactPayload {
  return {
    exercises: session.exercises.map(({ exerciseId, sets }) => ({
      exerciseId,
      sets: sets.map(set => toConfirmedInput(set.id, set))
    }))
  };
}

/** Новый подход, в котором ещё ничего не введено: не заполнен, а не ошибочен. */
export function isBlankNewSet(set: DraftSet): boolean {
  return set.id === undefined && Object.values(set.values).every(text => text.trim().length === 0);
}

/** Черновик без незаполненных новых подходов — для копии в браузере. */
export function stripBlankNewSets(drafts: readonly DraftExercise[]): DraftExercise[] {
  return drafts.map(draft => ({ ...draft, sets: draft.sets.filter(set => !isBlankNewSet(set)) }));
}

// Пустое значение, которое пусто и на сервере, не мешает, пока подход не отмечают выполненным.
function isEmptyAllowed({ id: measureId }: Measure, set: DraftSet, saved: ConfirmedSet | undefined): boolean {
  if (saved === undefined || (set.status === 'done' && saved.status !== 'done')) {
    return false;
  }

  return (saved.values.find(({ measure }) => measure.id === measureId)?.value ?? null) === null;
}

// Некорректные меры подхода: сначала меры с полем в порядке полей, затем остальные.
function invalidMeasures(measures: readonly Measure[], set: DraftSet, confirmed: ConfirmedSets): Measure[] {
  const saved = set.id === undefined ? undefined : confirmed.get(set.id);
  return [...listFieldMeasures(measures), ...listUnsupportedMeasures(measures)].filter(measure => {
    const value = parseDraftValue(set.values[measure.id] ?? '');
    return value === null ? !isEmptyAllowed(measure, set, saved) : !isMeasureValueValid(measure, value);
  });
}

function toSetInput(measures: readonly Measure[], set: DraftSet): WorkoutFactSetInput {
  const input = { values: toSetValueInputs(measures, set.values), status: set.status };
  return set.id === undefined ? input : { id: set.id, ...input };
}

// Некорректный подход с `id` остаётся на сервере в последнем подтверждённом виде.
function confirmedSetInput(set: DraftSet, confirmed: ConfirmedSets): WorkoutFactSetInput | undefined {
  const saved = set.id === undefined ? undefined : confirmed.get(set.id);
  return set.id === undefined || saved === undefined ? undefined : toConfirmedInput(set.id, saved);
}

// Подход в теле автосохранения (нет — пропускается) и его некорректные меры.
function autosaveSet(
  measures: readonly Measure[],
  set: DraftSet,
  confirmed: ConfirmedSets
): { readonly input?: WorkoutFactSetInput; readonly invalid: readonly Measure[] } {
  if (isBlankNewSet(set)) {
    return { invalid: [] };
  }

  const invalid = invalidMeasures(measures, set, confirmed);
  const input = invalid.length > 0 ? confirmedSetInput(set, confirmed) : toSetInput(measures, set);
  return input === undefined ? { invalid } : { input, invalid };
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
      const { input, invalid } = autosaveSet(draft.measures, set, confirmed);
      const [measure] = invalid;
      if (measure !== undefined) {
        invalidKeys[set.key] = invalid.map(({ id }) => id);
        firstInvalid ??= { exercisePosition, setPosition, exerciseName: draft.exerciseName, measure };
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

function describeUnsupported({ name }: Measure): string {
  return `«${name}» пока не вводится`;
}

/** Строгая проверка перед завершением: любой некорректный или незаполненный новый подход — ошибка. */
export function validateDrafts(drafts: readonly DraftExercise[], confirmed: ConfirmedSets): DraftsValidation {
  const exercises: WorkoutFactExerciseInput[] = [];
  const newSetKeys: NewSetKey[] = [];

  for (const [exercisePosition, draft] of drafts.entries()) {
    const sets: WorkoutFactSetInput[] = [];
    for (const set of draft.sets) {
      const [measure] = invalidMeasures(draft.measures, set, confirmed);
      if (measure !== undefined) {
        return { ok: false, error: describeInvalidValue(measure, draft.exerciseName), exercisePosition };
      }

      if (set.id === undefined) {
        newSetKeys.push({ exercisePosition, setPosition: sets.length, key: set.key });
      }
      sets.push(toSetInput(draft.measures, set));
    }
    exercises.push({ exerciseId: draft.exerciseId, sets });
  }

  return { ok: true, payload: { exercises }, newSetKeys };
}

/** У подхода пуста мера, для которой нет поля: отметить его выполненным нельзя. */
export function hasEmptyUnsupportedMeasure(
  measures: readonly Measure[],
  { values }: Pick<DraftSet, 'values'>
): boolean {
  return listUnsupportedMeasures(measures).some(({ id }) => (values[id] ?? '') === '');
}

function indexSets(session: WorkoutSession): ReadonlyMap<string, WorkoutSessionSet> {
  return new Map(session.exercises.flatMap(({ sets }) => sets.map(set => [set.id, set] as const)));
}

// Меры тренировки сервера важнее справочника: он мог загрузиться раньше смены мер.
function indexMeasures(session: WorkoutSession, catalogMeasures?: MeasuresByExercise): MeasuresByExercise {
  return new Map([
    ...(catalogMeasures ?? []),
    ...session.exercises.map(({ exerciseId, measures }) => [exerciseId, measures] as const)
  ]);
}

// Значения в порядке новых мер: оставшаяся — своя, добавленная — из подхода сервера.
function alignDraftValues(
  measures: readonly Measure[],
  values: DraftValues,
  serverSet: WorkoutSessionSet | undefined
): DraftValues {
  const serverValues = toDraftValues(alignSetValues(measures, serverSet?.values ?? []));
  return Object.fromEntries(measures.map(({ id }) => [id, values[id] ?? serverValues[id] ?? '']));
}

/**
 * Приводит черновик к нынешним мерам упражнений: они берутся из тренировки сервера, у ещё не сохранённого упражнения —
 * из справочника, без него остаются свои. Введённое в оставшихся мерах сохраняется. Нечего менять — тот же массив.
 */
export function alignDraftMeasures(
  drafts: DraftExercise[],
  session: WorkoutSession,
  catalogMeasures?: MeasuresByExercise
): DraftExercise[] {
  const measuresByExercise = indexMeasures(session, catalogMeasures);
  const serverSets = indexSets(session);
  const aligned = drafts.map(draft => {
    const measures = measuresByExercise.get(draft.exerciseId) ?? draft.measures;
    const sets = draft.sets.map(set => {
      const serverSet = set.id === undefined ? undefined : serverSets.get(set.id);
      return {
        ...set,
        values: alignDraftValues(measures, set.values, serverSet),
        target: serverSet === undefined ? set.target : serverSet.target
      };
    });
    return { ...draft, measures, sets };
  });

  return JSON.stringify(aligned) === JSON.stringify(drafts) ? drafts : aligned;
}

/**
 * То же правило для подтверждённой тренировки: значения оставшихся мер — её собственные, потому что `session` могла быть
 * прочитана до ответа на последнее сохранение.
 */
export function alignConfirmedMeasures(confirmed: WorkoutSession, session: WorkoutSession): WorkoutSession {
  const measuresByExercise = indexMeasures(session);
  const serverSets = indexSets(session);
  return {
    ...confirmed,
    exercises: confirmed.exercises.map(exercise => {
      const measures = measuresByExercise.get(exercise.exerciseId) ?? exercise.measures;
      const sets = exercise.sets.map(set => {
        const serverSet = serverSets.get(set.id);
        return {
          ...set,
          // Свои значения идут последними и перекрывают значения сервера.
          values: alignSetValues(measures, [...(serverSet?.values ?? []), ...set.values]),
          target: serverSet === undefined ? set.target : serverSet.target
        };
      });
      return { ...exercise, measures, sets };
    })
  };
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
      text: `Не сохранено: «${firstInvalid.exerciseName}», подход ${firstInvalid.setPosition + 1} — ${AUTOSAVE_REASONS[firstInvalid.measure.id] ?? describeUnsupported(firstInvalid.measure)}`
    };
  }

  return pending ? { kind: 'saving', text: 'Сохраняется…' } : { kind: 'saved', text: 'Сохранено' };
}
