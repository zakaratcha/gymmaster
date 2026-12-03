import { Then } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { requireScenarioAdminEmail } from '../commands/admin/scenarioAdmin';
import { requireScenarioTrainer } from '../commands/admin/scenarioTrainer';
import { findAuthJournalRecord } from '../commands/auth/authJournal';
import { requireGhostEmail } from '../commands/auth/ghostAccounts';
import { scenarioAddress } from '../commands/auth/scenarioAddresses';
import type { ApiWorld } from '../world.api';

const LOGIN_FAILURE_REASONS: Readonly<Record<string, string>> = {
  'некорректный ввод': 'invalid_input',
  'нет учётки': 'unknown_account',
  'учётка заблокирована': 'blocked_account',
  'неверный пароль': 'wrong_password'
};

function loginFailureReason(reason: string): string {
  const code = LOGIN_FAILURE_REASONS[reason];
  if (code === undefined) {
    throw new Error(`Неизвестная причина неудачного входа "${reason}"`);
  }

  return code;
}

function rememberRecord(this: ApiWorld, fields: Readonly<Record<string, string | undefined>>): void {
  this.authJournalLine = findAuthJournalRecord(fields).line;
}

Then(
  'в логе сервера есть запись о неудачном входе с email созданной учётки, адресом {word} и причиной {string}',
  function (this: ApiWorld, alias: string, reason: string) {
    rememberRecord.call(this, {
      event: 'login_failed',
      reason: loginFailureReason(reason),
      email: requireScenarioTrainer().email,
      address: scenarioAddress(alias)
    });
  }
);

Then(
  'в логе сервера есть запись о неудачном входе с этим email, адресом {word} и причиной {string}',
  function (this: ApiWorld, alias: string, reason: string) {
    rememberRecord.call(this, {
      event: 'login_failed',
      reason: loginFailureReason(reason),
      email: requireGhostEmail(),
      address: scenarioAddress(alias)
    });
  }
);

Then(
  'в логе сервера есть запись о неудачном входе с адресом {word} и причиной {string} без email',
  function (this: ApiWorld, alias: string, reason: string) {
    rememberRecord.call(this, {
      event: 'login_failed',
      reason: loginFailureReason(reason),
      email: undefined,
      address: scenarioAddress(alias)
    });
  }
);

Then(
  'в логе сервера есть запись об ограничении входа по учётке с email созданной учётки и адресом {word}',
  function (this: ApiWorld, alias: string) {
    rememberRecord.call(this, {
      event: 'rate_limited',
      limit: 'login_account',
      email: requireScenarioTrainer().email,
      address: scenarioAddress(alias)
    });
  }
);

Then(
  'в логе сервера есть запись об ограничении действий администратора с email администратора сценария и адресом {word}',
  function (this: ApiWorld, alias: string) {
    rememberRecord.call(this, {
      event: 'rate_limited',
      limit: 'admin_action',
      email: requireScenarioAdminEmail(),
      address: scenarioAddress(alias)
    });
  }
);

Then('запись не содержит {string}', function (this: ApiWorld, text: string) {
  expect(this.authJournalLine).toBeDefined();
  expect(this.authJournalLine).not.toContain(text);
});

Then('запись не содержит адрес {word}', function (this: ApiWorld, alias: string) {
  expect(this.authJournalLine).toBeDefined();
  expect(this.authJournalLine).not.toContain(scenarioAddress(alias));
});
