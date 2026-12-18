import { describe, expect, it } from 'vitest';

import { ApiError } from './api.models';
import { readApiErrorMessage, readRejectionMessage } from './api.utils';

describe('readApiErrorMessage', () => {
  it('не возвращает текст для пустой строки error', () => {
    expect(readApiErrorMessage({ error: '' })).toBeUndefined();
  });

  it('не возвращает текст, если тело не объект', () => {
    expect(readApiErrorMessage('Неверный текущий пароль')).toBeUndefined();
    expect(readApiErrorMessage(null)).toBeUndefined();
  });

  it('не возвращает текст, если поля error нет', () => {
    expect(readApiErrorMessage({ message: 'Неверный текущий пароль' })).toBeUndefined();
  });
});

describe('readRejectionMessage', () => {
  it.each([400, 409])('возвращает текст сервера для статуса %d', status => {
    expect(readRejectionMessage(new ApiError(status, { error: 'Мера «Вес» уже есть' }))).toBe('Мера «Вес» уже есть');
  });

  it('не возвращает текст, если в ответе его нет', () => {
    expect(readRejectionMessage(new ApiError(400, {}))).toBeUndefined();
    expect(readRejectionMessage(new ApiError(409, 'Conflict'))).toBeUndefined();
  });

  it.each([401, 403, 404, 500])('не возвращает текст для статуса %d', status => {
    expect(readRejectionMessage(new ApiError(status, { error: 'not_found' }))).toBeUndefined();
  });

  it('не возвращает текст для других ошибок', () => {
    expect(readRejectionMessage(new TypeError('Failed to fetch'))).toBeUndefined();
    expect(readRejectionMessage({ status: 400, body: { error: 'Мера «Вес» уже есть' } })).toBeUndefined();
  });
});
