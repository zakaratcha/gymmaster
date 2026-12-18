import { describe, expect, it } from 'vitest';

import { collapseSpaces } from './text.utils.ts';

describe('collapseSpaces', () => {
  it('убирает пробельные символы по краям', () => {
    expect(collapseSpaces(' \t Повторы левой \n ')).toBe('Повторы левой');
  });

  it('идущие подряд пробельные символы внутри заменяет одним пробелом', () => {
    expect(collapseSpaces('Повторы   левой')).toBe('Повторы левой');
    expect(collapseSpaces('Повторы\tлевой\r\nрукой')).toBe('Повторы левой рукой');
  });

  it.each(['', ' '.repeat(3), ' \t\n '])('для %j возвращает пустую строку', text => {
    expect(collapseSpaces(text)).toBe('');
  });

  it('не меняет регистр, «ё» и остальные символы', () => {
    expect(collapseSpaces('Подъём НОГ (30°)')).toBe('Подъём НОГ (30°)');
  });
});
