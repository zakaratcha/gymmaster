export type AdminCliCommand = 'create' | 'grant' | 'revoke';

export const ADMIN_CLI_COMMANDS: readonly AdminCliCommand[] = ['create', 'grant', 'revoke'];

export type ParsedAdminCliArgs =
  | { readonly ok: true; readonly command: AdminCliCommand; readonly email: string }
  | { readonly ok: false };

/** Состояние разбора ESC-последовательности терминала. */
export type PasswordInputEscape = 'none' | 'esc' | 'csi' | 'ss3';

export type PasswordInputState = {
  readonly value: string;
  readonly escape: PasswordInputEscape;
};

export const INITIAL_PASSWORD_INPUT_STATE: PasswordInputState = { value: '', escape: 'none' };

export type PasswordInputStep = {
  readonly state: PasswordInputState;
  readonly result: 'pending' | { readonly done: string } | 'cancel';
};
