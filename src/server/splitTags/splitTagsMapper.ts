import type { AddSplitTagRequest, RenameSplitTagRequest } from '../../services/splitTags/splitTags.models.ts';
import { isArray } from '../../services/util/typeGuards/isArray.ts';

export type ValidatedAddSplitTagInput = AddSplitTagRequest;

export type ValidatedRenameSplitTagInput = RenameSplitTagRequest;

type ValidationResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

export function validateAddSplitTagInput(body: unknown): ValidationResult<ValidatedAddSplitTagInput> {
  if (typeof body !== 'object' || body === null || isArray(body)) {
    return { ok: false, error: 'Некорректное тело запроса' };
  }

  const tag: unknown = Object.hasOwn(body, 'tag') ? Reflect.get(body, 'tag') : undefined;
  if (typeof tag !== 'string' || tag.trim().length === 0) {
    return { ok: false, error: 'Поле tag обязательно' };
  }

  return { ok: true, value: { tag: tag.trim() } };
}

export function validateSplitTagQuery(value: unknown): ValidationResult<string> {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return { ok: false, error: 'Параметр tag обязателен' };
  }

  return { ok: true, value };
}
