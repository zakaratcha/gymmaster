import {
  ADMIN_CLI_COMMANDS,
  type ParsedAdminCliArgs,
  type PasswordInputEscape,
  type PasswordInputState,
  type PasswordInputStep
} from './adminCli.models.ts';

/** argv после пути скрипта: ровно подкоманда и email. Email возвращается сырым вводом. */
export function parseAdminCliArgs(argv: readonly string[]): ParsedAdminCliArgs {
  if (argv.length !== 2) {
    return { ok: false };
  }

  const [rawCommand, email] = argv;
  const command = ADMIN_CLI_COMMANDS.find(candidate => candidate === rawCommand);
  if (command === undefined || email === undefined) {
    return { ok: false };
  }

  return { ok: true, command, email };
}

/** Первая строка текста без завершающего `\n` или `\r\n`. */
export function readFirstLine(text: string): string {
  const newline = text.indexOf('\n');
  if (newline === -1) {
    return text;
  }

  const line = text.slice(0, newline);
  return line.endsWith('\r') ? line.slice(0, -1) : line;
}

function codePointOf(char: string): number {
  return char.codePointAt(0) ?? 0;
}

function isIgnoredControl(char: string): boolean {
  const code = codePointOf(char);
  return code <= 0x1f || (code >= 0x80 && code <= 0x9f);
}

function removeLastCodePoint(value: string): string {
  return [...value].slice(0, -1).join('');
}

/** Следующее состояние ESC-последовательности; сам code point всегда отбрасывается. */
function continueEscape(escape: Exclude<PasswordInputEscape, 'none'>, char: string): PasswordInputEscape {
  if (escape === 'esc') {
    if (char === '[') {
      return 'csi';
    }
    return char === 'O' ? 'ss3' : 'none';
  }

  if (escape === 'csi') {
    const code = codePointOf(char);
    return code >= 0x20 && code <= 0x3f ? 'csi' : 'none';
  }

  return 'none';
}

/** Состояние после обычного code point: начало ESC, пропуск управляющего или добавление к паролю. */
function applyPlainCodePoint(state: PasswordInputState, char: string): PasswordInputState {
  if (state.escape !== 'none') {
    return { value: state.value, escape: continueEscape(state.escape, char) };
  }

  if (char === '\u001B') {
    return { value: state.value, escape: 'esc' };
  }

  if (isIgnoredControl(char)) {
    return state;
  }

  return { value: state.value + char, escape: 'none' };
}

/** Чистая обработка чанка raw-ввода пароля из терминала (chunk — строка после `setEncoding('utf8')`). */
export function applyPasswordInput(state: PasswordInputState, chunk: string): PasswordInputStep {
  let current = state;

  for (const char of chunk) {
    if (char === '\u0003') {
      return { state: current, result: 'cancel' };
    }

    if (char === '\u0004') {
      if (current.value.length === 0) {
        return { state: current, result: 'cancel' };
      }
      continue;
    }

    if (char === '\r' || char === '\n') {
      return { state: current, result: { done: current.value } };
    }

    current =
      char === '\u007F' || char === '\b'
        ? { value: removeLastCodePoint(current.value), escape: current.escape }
        : applyPlainCodePoint(current, char);
  }

  return { state: current, result: 'pending' };
}
