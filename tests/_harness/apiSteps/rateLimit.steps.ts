import { setTimeout as delay } from 'node:timers/promises';
import { Given, Then } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import { DEV_RATE_LIMIT_CONFIG } from '../../../src/server/auth/rateLimit.models';
import type { ApiError } from '../../../src/services/api/api.models';
import type { ApiWorld } from '../world.api';

const EXPIRY_MARGIN_MS = 500;

function expectPositiveRetryAfter(error: ApiError | undefined): void {
  expect(error).toBeDefined();
  const retryAfter = error?.headers.get('Retry-After') ?? '';
  expect(retryAfter).toMatch(/^\d+$/);
  expect(Number(retryAfter)).toBeGreaterThan(0);
}

Given('срок ограничения истёк', async function () {
  const lockoutMs = Math.max(...Object.values(DEV_RATE_LIMIT_CONFIG).map(rule => rule.lockoutMs));
  await delay(lockoutMs + EXPIRY_MARGIN_MS);
});

Then('заголовок Retry-After отказа содержит положительное число секунд', function (this: ApiWorld) {
  expectPositiveRetryAfter(this.lastError);
});

Then('заголовок Retry-After отказа смены пароля содержит положительное число секунд', function (this: ApiWorld) {
  expectPositiveRetryAfter(this.passwordChangeError);
});

Then('заголовок Retry-After ответа содержит положительное число секунд', function (this: ApiWorld) {
  const response = this.httpResponse;
  if (response === undefined) {
    throw new Error('В сценарии не было сырого запроса');
  }

  const retryAfter = response.headers.get('Retry-After') ?? '';
  expect(retryAfter, response.text).toMatch(/^\d+$/);
  expect(Number(retryAfter)).toBeGreaterThan(0);
});
