import type { Exercise } from '../../services/exercises/exercises.models.ts';
import { cleanExerciseName } from '../../services/exercises/exercises.utils.ts';
import type { ExerciseTags } from '../../services/exercises/exerciseTags.models.ts';
import { isEquipment, isMuscleGroup } from '../../services/exercises/exerciseTags.typeguards.ts';
import { isEquipmentAllowed } from '../../services/exercises/exerciseTags.utils.ts';
import { isArray } from '../../services/util/typeGuards/isArray.ts';
import type { ExerciseRow } from '../db/schema.ts';

export function toPublicExercise(row: ExerciseRow, used: boolean, tags: ExerciseTags): Exercise {
  return {
    id: row.id,
    name: row.name,
    ...(row.notes === null ? {} : { notes: row.notes }),
    ...(row.archivedAt === null ? {} : { archivedAt: row.archivedAt }),
    used,
    muscleGroups: tags.muscleGroups,
    equipment: tags.equipment,
    customTags: tags.customTags
  };
}

export type ValidatedCreateExerciseInput = Partial<ExerciseTags> & {
  readonly name: string;
  readonly notes?: string;
};

export type ValidatedUpdateExerciseInput = Partial<ExerciseTags> & {
  readonly name?: string;
  readonly notes?: string | null;
  readonly archived?: boolean;
};

type ValidationResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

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

  const tagsResult = parseTags(body);
  if (!tagsResult.ok) {
    return tagsResult;
  }

  return {
    ok: true,
    value: {
      name: nameResult.value,
      ...(notesResult.value === undefined ? {} : { notes: notesResult.value }),
      ...tagsResult.value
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

  const tagsResult = parseTags(body);
  if (!tagsResult.ok) {
    return tagsResult;
  }

  if (!hasName && !hasNotes && !hasArchived && Object.keys(tagsResult.value).length === 0) {
    return { ok: false, error: 'Нет полей для обновления' };
  }

  return { ok: true, value: { ...value, ...tagsResult.value } };
}
