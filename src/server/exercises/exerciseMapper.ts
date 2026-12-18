import { MAX_MEASURES, type Measure, type MeasureInput } from '../../services/exercises/exerciseMeasures.models.ts';
import { isMeasureKind } from '../../services/exercises/exerciseMeasures.typeguards.ts';
import { buildNewMeasure, toMeasureNameKey } from '../../services/exercises/exerciseMeasures.utils.ts';
import type { Exercise } from '../../services/exercises/exercises.models.ts';
import { cleanExerciseName } from '../../services/exercises/exercises.utils.ts';
import type { ExerciseTags } from '../../services/exercises/exerciseTags.models.ts';
import { isEquipment, isMuscleGroup } from '../../services/exercises/exerciseTags.typeguards.ts';
import { isEquipmentAllowed } from '../../services/exercises/exerciseTags.utils.ts';
import { isArray } from '../../services/util/typeGuards/isArray.ts';
import type { ExerciseRow } from '../db/schema.ts';

export function toPublicExercise(
  row: ExerciseRow,
  used: boolean,
  tags: ExerciseTags,
  measures: readonly Measure[]
): Exercise {
  return {
    id: row.id,
    name: row.name,
    ...(row.notes === null ? {} : { notes: row.notes }),
    ...(row.archivedAt === null ? {} : { archivedAt: row.archivedAt }),
    used,
    muscleGroups: tags.muscleGroups,
    equipment: tags.equipment,
    customTags: tags.customTags,
    measures
  };
}

/** Отказ в удалении своей меры: где она стоит, что сделать и что при этом пропадёт. Правки в архиве нет, поэтому про него сказано отдельно. */
export function formatMeasureInUseError(
  measureName: string,
  exercises: readonly Pick<ExerciseRow, 'archivedAt' | 'name'>[],
  recorded: boolean
): string {
  const names = exercises.map(({ name, archivedAt }) => `«${name}»${archivedAt === null ? '' : ' (в архиве)'}`);
  const archivedHint = exercises.some(({ archivedAt }) => archivedAt !== null)
    ? ', архивные для этого верните из архива'
    : '';
  const recordedHint = recorded ? '. Значения меры в планах и идущих тренировках при этом пропадут' : '';
  return (
    `Мера «${measureName}» стоит в упражнениях: ${names.join(', ')}. ` +
    `Сначала уберите её из них и сохраните упражнения${archivedHint}${recordedHint}`
  );
}

/** Отказ в удалении своей меры, записанной в завершённых тренировках: они не меняются. */
export function formatMeasureRecordedError(measureName: string, exerciseNames: readonly string[]): string {
  const names = exerciseNames.map(name => `«${name}»`).join(', ');
  return `Меру «${measureName}» нельзя удалить: её значения записаны в завершённых тренировках с упражнениями: ${names}`;
}

export type ValidatedCreateExerciseInput = Partial<ExerciseTags> & {
  readonly name: string;
  readonly notes?: string;
  readonly measures?: readonly MeasureInput[];
};

export type ValidatedUpdateExerciseInput = Partial<ExerciseTags> & {
  readonly name?: string;
  readonly notes?: string | null;
  readonly archived?: boolean;
  readonly measures?: readonly MeasureInput[];
};

export type ValidationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

function readRecordField(record: object, key: string): unknown {
  if (!Object.hasOwn(record, key)) {
    return undefined;
  }

  return Reflect.get(record, key);
}

function parseName(value: unknown, fieldName: string): ValidationResult<string> {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return { ok: false, error: `Поле ${fieldName} обязательно` };
  }

  return { ok: true, value: cleanExerciseName(value) };
}

function parseOptionalNotes(value: unknown, fieldName: string): ValidationResult<string | undefined> {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== 'string') {
    return { ok: false, error: `Поле ${fieldName} должно быть строкой` };
  }

  return { ok: true, value: value };
}

/** `null` в обновлении очищает заметки. */
function parseUpdateNotes(value: unknown): ValidationResult<string | null | undefined> {
  if (value === null) {
    return { ok: true, value: null };
  }

  return parseOptionalNotes(value, 'notes');
}

function parseArchived(value: unknown): ValidationResult<boolean> {
  if (typeof value !== 'boolean') {
    return { ok: false, error: 'Поле archived должно быть логическим значением' };
  }

  return { ok: true, value };
}

function parseStringList(value: unknown, fieldName: string): ValidationResult<readonly string[]> {
  if (!isArray(value) || !value.every(item => typeof item === 'string')) {
    return { ok: false, error: `Поле ${fieldName} должно быть списком строк` };
  }

  return { ok: true, value };
}

/** Список кодов каталога; `unknownError` — начало ошибки о значении не из каталога. */
function parseCatalogList<T extends string>(
  value: unknown,
  fieldName: string,
  isKnown: (item: string) => item is T,
  unknownError: string
): ValidationResult<readonly T[]> {
  const listResult = parseStringList(value, fieldName);
  if (!listResult.ok) {
    return listResult;
  }

  const items: T[] = [];
  for (const item of listResult.value) {
    if (!isKnown(item)) {
      return { ok: false, error: `${unknownError}: ${item}` };
    }
    items.push(item);
  }

  return { ok: true, value: items };
}

/** Переданные списки тегов; не переданных в результате нет. */
function parseTags(body: object): ValidationResult<Partial<ExerciseTags>> {
  const tags: { -readonly [Kind in keyof ExerciseTags]?: ExerciseTags[Kind] } = {};

  if (Object.hasOwn(body, 'muscleGroups')) {
    const result = parseCatalogList(
      readRecordField(body, 'muscleGroups'),
      'muscleGroups',
      isMuscleGroup,
      'Неизвестная группа мышц'
    );
    if (!result.ok) {
      return result;
    }
    tags.muscleGroups = result.value;
  }

  if (Object.hasOwn(body, 'equipment')) {
    const result = parseCatalogList(
      readRecordField(body, 'equipment'),
      'equipment',
      isEquipment,
      'Неизвестное оборудование'
    );
    if (!result.ok) {
      return result;
    }
    if (!isEquipmentAllowed(result.value)) {
      return { ok: false, error: '«Без оборудования» нельзя сочетать с другим оборудованием' };
    }
    tags.equipment = result.value;
  }

  if (Object.hasOwn(body, 'customTags')) {
    const result = parseStringList(readRecordField(body, 'customTags'), 'customTags');
    if (!result.ok) {
      return result;
    }
    tags.customTags = result.value;
  }

  return { ok: true, value: tags };
}

function parseNewMeasure(measure: object): ValidationResult<MeasureInput> {
  const name = readRecordField(measure, 'name');
  if (typeof name !== 'string' || name.trim().length === 0) {
    return { ok: false, error: 'Укажите название меры' };
  }

  const kind = readRecordField(measure, 'kind');
  if (typeof kind !== 'string' || !isMeasureKind(kind)) {
    return { ok: false, error: 'Вид меры — integer, decimal или time' };
  }

  const unit = readRecordField(measure, 'unit');
  if (unit !== undefined && typeof unit !== 'string') {
    return { ok: false, error: 'Единица меры должна быть строкой' };
  }
  if (kind === 'time' && unit !== undefined && unit.trim().length > 0) {
    return { ok: false, error: 'У меры вида time нет единицы' };
  }

  return { ok: true, value: buildNewMeasure({ name, unit, kind }) };
}

const MEASURE_LIST_ERROR = 'Поле measures должно быть списком мер';

/** У меры с `id` остальные поля не читаются. */
function parseMeasure(value: unknown): ValidationResult<MeasureInput> {
  if (typeof value !== 'object' || value === null || isArray(value)) {
    return { ok: false, error: MEASURE_LIST_ERROR };
  }

  const id = readRecordField(value, 'id');
  if (id === undefined) {
    return parseNewMeasure(value);
  }

  return typeof id === 'string' ? { ok: true, value: { id } } : { ok: false, error: MEASURE_LIST_ERROR };
}

/** Меры с `id` и новые меры по порядку. Есть ли такие `id` и свободны ли названия, проверяет `resolveMeasures`. */
function parseMeasures(value: unknown): ValidationResult<readonly MeasureInput[]> {
  if (!isArray(value)) {
    return { ok: false, error: MEASURE_LIST_ERROR };
  }
  if (value.length === 0) {
    return { ok: false, error: 'Укажите хотя бы одну меру' };
  }
  if (value.length > MAX_MEASURES) {
    return { ok: false, error: `У упражнения может быть не больше ${MAX_MEASURES} мер` };
  }

  const measures = new Map<string, MeasureInput>();
  for (const item of value) {
    const result = parseMeasure(item);
    if (!result.ok) {
      return result;
    }

    const measure = result.value;
    const key = 'id' in measure ? `id:${measure.id}` : `name:${toMeasureNameKey(measure.name)}`;
    if (measures.has(key)) {
      return { ok: false, error: 'Одна мера не может стоять в упражнении дважды' };
    }
    measures.set(key, measure);
  }

  return { ok: true, value: [...measures.values()] };
}

/** Переданные теги и меры; не переданных полей в результате нет. */
function parseTagsAndMeasures(
  body: object
): ValidationResult<Partial<ExerciseTags> & { readonly measures?: readonly MeasureInput[] }> {
  const tagsResult = parseTags(body);
  if (!tagsResult.ok || !Object.hasOwn(body, 'measures')) {
    return tagsResult;
  }

  const measuresResult = parseMeasures(readRecordField(body, 'measures'));
  if (!measuresResult.ok) {
    return measuresResult;
  }

  return { ok: true, value: { ...tagsResult.value, measures: measuresResult.value } };
}

export function validateCreateExerciseInput(body: unknown): ValidationResult<ValidatedCreateExerciseInput> {
  if (typeof body !== 'object' || body === null) {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const nameResult = parseName(readRecordField(body, 'name'), 'name');
  if (!nameResult.ok) {
    return nameResult;
  }

  const notesResult = parseOptionalNotes(readRecordField(body, 'notes'), 'notes');
  if (!notesResult.ok) {
    return notesResult;
  }

  const settingsResult = parseTagsAndMeasures(body);
  if (!settingsResult.ok) {
    return settingsResult;
  }

  return {
    ok: true,
    value: {
      name: nameResult.value,
      ...(notesResult.value === undefined ? {} : { notes: notesResult.value }),
      ...settingsResult.value
    }
  };
}

export function validateUpdateExerciseInput(body: unknown): ValidationResult<ValidatedUpdateExerciseInput> {
  if (typeof body !== 'object' || body === null) {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const value: {
    name?: string;
    notes?: string | null;
    archived?: boolean;
  } = {};
  const hasName = Object.hasOwn(body, 'name');
  const hasNotes = Object.hasOwn(body, 'notes');
  const hasArchived = Object.hasOwn(body, 'archived');

  if (hasName) {
    const nameResult = parseName(readRecordField(body, 'name'), 'name');
    if (!nameResult.ok) {
      return nameResult;
    }
    value.name = nameResult.value;
  }

  if (hasNotes) {
    const notesResult = parseUpdateNotes(readRecordField(body, 'notes'));
    if (!notesResult.ok) {
      return notesResult;
    }
    value.notes = notesResult.value;
  }

  if (hasArchived) {
    const archivedResult = parseArchived(readRecordField(body, 'archived'));
    if (!archivedResult.ok) {
      return archivedResult;
    }
    value.archived = archivedResult.value;
  }

  const settingsResult = parseTagsAndMeasures(body);
  if (!settingsResult.ok) {
    return settingsResult;
  }

  if (!hasName && !hasNotes && !hasArchived && Object.keys(settingsResult.value).length === 0) {
    return { ok: false, error: 'Нет полей для обновления' };
  }

  return { ok: true, value: { ...value, ...settingsResult.value } };
}
