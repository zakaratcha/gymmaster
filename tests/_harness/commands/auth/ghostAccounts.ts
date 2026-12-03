import { randomUUID } from 'node:crypto';

let ghostEmail: string | undefined;

export function resetGhostAccount(): void {
  ghostEmail = undefined;
}

/** Уникальный email, учётки с которым нет. */
export function createGhostEmail(): string {
  return `ghost-${randomUUID()}@local`;
}

export function rememberGhostEmail(): string {
  ghostEmail = createGhostEmail();
  return ghostEmail;
}

export function requireGhostEmail(): string {
  if (ghostEmail === undefined) {
    throw new Error('Нет несуществующего email сценария');
  }

  return ghostEmail;
}
