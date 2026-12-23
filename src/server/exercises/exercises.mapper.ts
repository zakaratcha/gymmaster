import { MAX_MEASURES, type Measure, type MeasureInput } from '../../services/exercises/exerciseMeasures.models.ts';
import { isMeasureKind } from '../../services/exercises/exerciseMeasures.typeguards.ts';
import { buildNewMeasure, toMeasureNameKey } from '../../services/exercises/exerciseMeasures.utils.ts';
import type { Exercise } from '../../services/exercises/exercises.models.ts';
import { cleanExerciseName } from '../../services/exercises/exercises.utils.ts';
import type { ExerciseTags } from '../../services/exercises/exerciseTags.models.ts';
import { isEquipment, isMuscleGroup } from '../../services/exercises/exerciseTags.typeguards.ts';
import {
  isEquipmentAllowed,
  sortCustomTags,
  sortEquipment,
  sortMuscleGroups
} from '../../services/exercises/exerciseTags.utils.ts';
import { isArray } from '../../services/util/typeGuards/isArray.ts';
import type { ValidatorResult } from '../common/validatorSchema.ts';
import type { ExerciseRow, ExerciseTagKind, ExerciseTagRow } from '../db/schema.ts';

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

export function toExerciseTags(rows: readonly ExerciseTagRow[]): ExerciseTags {
  const readTags = (kind: ExerciseTagKind): string[] => rows.filter(row => row.kind === kind).map(row => row.tag);

  return {
    muscleGroups: sortMuscleGroups(readTags('muscle_group').filter(tag => isMuscleGroup(tag))),
    equipment: sortEquipment(readTags('equipment').filter(tag => isEquipment(tag))),
    customTags: sortCustomTags(readTags('custom'))
  };
}

export function areMeasuresSame(first: readonly Measure[], second: readonly Measure[]): boolean {
  return first.length === second.length && first.every(({ id }, index) => id === second[index]?.id);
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

function readRecordField(record: object, key: string): unknown {
  if (!Object.hasOwn(record, key)) {
    return undefined;
  }

  return Reflect.get(record, key);
}

function parseName(value: unknown, fieldName: string): ValidatorResult<string> {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return { ok: false, error: `Поле ${fieldName} обязательно` };
  }

  return { ok: true, value: cleanExerciseName(value) };
}

function parseOptionalNotes(value: unknown, fieldName: string): ValidatorResult<string | undefined> {
  if (value === undefined) {
    return { ok: true, value: undefined };
  }

  if (typeof value !== 'string') {
    return { ok: false, error: `Поле ${fieldName} должно быть строкой` };
  }

  return { ok: true, value: value };
}

/** `null` в обновлении очищает заметки. */
function parseUpdateNotes(value: unknown): ValidatorResult<string | null | undefined> {
  if (value === null) {
    return { ok: true, value: null };
  }

  return parseOptionalNotes(value, 'notes');
}

function parseArchived(value: unknown): ValidatorResult<boolean> {
  if (typeof value !== 'boolean') {
    return { ok: false, error: 'Поле archived должно быть логическим значением' };
  }

  return { ok: true, value };
}

function parseStringList(value: unknown, fieldName: string): ValidatorResult<readonly string[]> {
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
): ValidatorResult<readonly T[]> {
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
function parseTags(body: object): ValidatorResult<Partial<ExerciseTags>> {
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

function parseNewMeasure(measure: object): ValidatorResult<MeasureInput> {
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
function parseMeasure(value: unknown): ValidatorResult<MeasureInput> {
  if (typeof value !== 'object' || value === null || isArray(value)) {
    return { ok: false, error: MEASURE_LIST_ERROR };
  }

  const id = readRecordField(value, 'id');
  if (id === undefined) {
    return parseNewMeasure(value);
  }

  return typeof id === 'string' ? { ok: true, value: { id } } : { ok: false, error: MEASURE_LIST_ERROR };
}

/** Меры с `id` и новые меры по порядку. Есть ли такие `id` и свободны ли названия, проверяет `MeasuresService.resolve`. */
function parseMeasures(value: unknown): ValidatorResult<readonly MeasureInput[]> {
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
): ValidatorResult<Partial<ExerciseTags> & { readonly measures?: readonly MeasureInput[] }> {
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

export function validateCreateExerciseInput(body: unknown): ValidatorResult<ValidatedCreateExerciseInput> {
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

export function validateUpdateExerciseInput(body: unknown): ValidatorResult<ValidatedUpdateExerciseInput> {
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

/** `includeArchived` в запросе списка: архивные — только при `true`, любое другое значение — без них, не ошибка. */
export function validateIncludeArchivedQuery(value: unknown): ValidatorResult<boolean> {
  return { ok: true, value: value === 'true' };
}
