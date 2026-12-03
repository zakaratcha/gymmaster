import { describe, expect, it } from 'vitest';

import { INITIAL_PASSWORD_INPUT_STATE, type PasswordInputState } from './adminCli.models.ts';
import { applyPasswordInput, parseAdminCliArgs, readFirstLine } from './adminCli.utils.ts';

describe('parseAdminCliArgs', () => {
  it.each(['create', 'grant', 'revoke'] as const)('разбирает подкоманду %s и сырой email', command => {
    expect(parseAdminCliArgs([command, ' Owner@Example.com '])).toEqual({
      ok: true,
      command,
      email: ' Owner@Example.com '
    });
  });

  it('отклоняет отсутствующие аргументы', () => {
    expect(parseAdminCliArgs([])).toEqual({ ok: false });
    expect(parseAdminCliArgs(['create'])).toEqual({ ok: false });
  });

  it('отклоняет лишние аргументы', () => {
    expect(parseAdminCliArgs(['create', 'owner@example.com', 'secret-123'])).toEqual({ ok: false });
  });

  it('отклоняет неизвестную подкоманду', () => {
    expect(parseAdminCliArgs(['delete', 'owner@example.com'])).toEqual({ ok: false });
    expect(parseAdminCliArgs(['owner@example.com', 'create'])).toEqual({ ok: false });
  });
});

describe('readFirstLine', () => {
  it(String.raw`отрезает завершающий \n`, () => {
    expect(readFirstLine('secret-123\n')).toBe('secret-123');
  });

  it(String.raw`отрезает завершающий \r\n`, () => {
    expect(readFirstLine('secret-123\r\n')).toBe('secret-123');
  });

  it('возвращает текст без перевода строки целиком', () => {
    expect(readFirstLine('secret-123')).toBe('secret-123');
  });

  it('на пустом вводе возвращает пустую строку', () => {
    expect(readFirstLine('')).toBe('');
    expect(readFirstLine('\n')).toBe('');
  });

  it('из многострочного ввода берёт только первую строку', () => {
    expect(readFirstLine('first line\r\nsecond\nthird\n')).toBe('first line');
  });
});

function typed(value: string, escape: PasswordInputState['escape'] = 'none'): PasswordInputState {
  return { value, escape };
}

describe('applyPasswordInput', () => {
  it('накапливает печатные символы до Enter', () => {
    expect(applyPasswordInput(INITIAL_PASSWORD_INPUT_STATE, 'secret')).toEqual({
      state: typed('secret'),
      result: 'pending'
    });
    expect(applyPasswordInput(typed('secret'), '-123\r')).toEqual({
      state: typed('secret-123'),
      result: { done: 'secret-123' }
    });
  });

  it('принимает кириллицу и эмодзи вне BMP', () => {
    expect(applyPasswordInput(INITIAL_PASSWORD_INPUT_STATE, 'пароль😀\n').result).toEqual({ done: 'пароль😀' });
  });

  it('Backspace на пустом буфере ничего не делает', () => {
    expect(applyPasswordInput(INITIAL_PASSWORD_INPUT_STATE, '\u007F\b')).toEqual({
      state: INITIAL_PASSWORD_INPUT_STATE,
      result: 'pending'
    });
  });

  it('Backspace удаляет последний символ', () => {
    expect(applyPasswordInput(typed('abc'), '\u007F').state).toEqual(typed('ab'));
    expect(applyPasswordInput(typed('abc'), '\b').state).toEqual(typed('ab'));
  });

  it('Backspace после символа вне BMP удаляет code point целиком', () => {
    expect(applyPasswordInput(typed('a😀'), '\u007F').state).toEqual(typed('a'));
  });

  it.each(['\r', '\n'])('Enter %j посреди чанка завершает ввод и отбрасывает остаток', enter => {
    expect(applyPasswordInput(typed('se'), `cret${enter}tail\r`)).toEqual({
      state: typed('secret'),
      result: { done: 'secret' }
    });
  });

  it('Enter на пустом буфере завершает ввод пустым паролем', () => {
    expect(applyPasswordInput(INITIAL_PASSWORD_INPUT_STATE, '\r').result).toEqual({ done: '' });
  });

  it('Ctrl+C отменяет ввод на пустом и непустом буфере', () => {
    expect(applyPasswordInput(INITIAL_PASSWORD_INPUT_STATE, '\u0003').result).toBe('cancel');
    expect(applyPasswordInput(typed('secret'), 'x\u0003\r').result).toBe('cancel');
  });

  it('Ctrl+D отменяет ввод на пустом буфере', () => {
    expect(applyPasswordInput(INITIAL_PASSWORD_INPUT_STATE, '\u0004').result).toBe('cancel');
  });

  it('Ctrl+D на непустом буфере игнорируется', () => {
    expect(applyPasswordInput(typed('secret'), '\u0004')).toEqual({ state: typed('secret'), result: 'pending' });
    expect(applyPasswordInput(typed('se'), '\u0004cret\r').result).toEqual({ done: 'secret' });
  });

  it('отбрасывает стрелки CSI и SS3', () => {
    expect(applyPasswordInput(typed('ab'), '\u001B[Dc\u001BOAd')).toEqual({ state: typed('abcd'), result: 'pending' });
  });

  it('отбрасывает CSI с параметрами', () => {
    expect(applyPasswordInput(typed('ab'), '\u001B[1;5Dc')).toEqual({ state: typed('abc'), result: 'pending' });
  });

  it('сохраняет состояние ESC-последовательности между чанками', () => {
    const esc = applyPasswordInput(typed('ab'), '\u001B');
    expect(esc).toEqual({ state: typed('ab', 'esc'), result: 'pending' });

    const csi = applyPasswordInput(esc.state, '[1;');
    expect(csi).toEqual({ state: typed('ab', 'csi'), result: 'pending' });

    expect(applyPasswordInput(csi.state, '5Dc')).toEqual({ state: typed('abc'), result: 'pending' });

    const ss3 = applyPasswordInput(typed('ab'), '\u001BO');
    expect(ss3.state).toEqual(typed('ab', 'ss3'));
    expect(applyPasswordInput(ss3.state, 'Ac').state).toEqual(typed('abc'));
  });

  it('ESC с прочим символом отбрасывает оба', () => {
    expect(applyPasswordInput(typed('ab'), '\u001Bxc').state).toEqual(typed('abc'));
  });

  it('игнорирует табуляцию и прочие управляющие символы', () => {
    expect(applyPasswordInput(typed('ab'), '\t\u0000\u0001\u001F\u0080\u009Fc').state).toEqual(typed('abc'));
  });

  it('не мутирует входное состояние', () => {
    const state = typed('ab', 'csi');
    const snapshot = { ...state };

    applyPasswordInput(state, 'Dcd\u007F\r');

    expect(state).toEqual(snapshot);
  });
});
