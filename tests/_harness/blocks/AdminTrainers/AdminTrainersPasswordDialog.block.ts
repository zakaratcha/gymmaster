import { expect } from '@playwright/test';
import type { Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';

const PASSWORD_PATH = /^\/api\/admin\/trainers\/[^/]+\/password$/;

export class AdminTrainersPasswordDialogBlock extends Block {
  readonly selectors = {
    root: '.AdminTrainers-PasswordDialog',
    passwordInput: '.AdminTrainers-PasswordDialog .Input-Control'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async submit(password: string): Promise<void> {
    await this.findBySelector('passwordInput').fill(password);
    const [response] = await Promise.all([
      this.page.waitForResponse(
        result => result.request().method() === 'PUT' && PASSWORD_PATH.test(new URL(result.url()).pathname),
        { timeout: 5000 }
      ),
      this.findBySelector('root').getByRole('button', { name: 'Сбросить пароль', exact: true }).click()
    ]);
    expect(response.ok()).toBe(true);
  }

  async expectRevealed(password: string): Promise<void> {
    const revealed = this.findBySelector('root').getByText(password, { exact: true });
    // Пока элемента нет, expect строит ARIA-снимок всей страницы; на длинном списке тренеров это дольше таймаута.
    await revealed.waitFor({ state: 'visible', timeout: 5000 });
    await expect(revealed).toBeVisible();
  }

  async close(): Promise<void> {
    await this.findBySelector('root')
      .getByRole('button', { name: 'Закрыть', exact: true })
      .and(this.page.locator(':not(.Dialog-Close)'))
      .click();
  }
}
