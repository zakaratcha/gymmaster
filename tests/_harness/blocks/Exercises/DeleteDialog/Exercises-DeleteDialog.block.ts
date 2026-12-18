import { expect } from '@playwright/test';
import type { Page as PlaywrightPage, Route } from 'playwright';

import { Block } from '../../../classes/Block';

const EXERCISE_PATH = /\/api\/exercises\/[^/]+$/;

async function failWithServerError(route: Route): Promise<void> {
  await route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'Временная ошибка сервера' })
  });
}

export class ExercisesDeleteDialogBlock extends Block {
  readonly selectors = {
    root: 'dialog.Exercises-DeleteDialog',
    title: 'dialog.Exercises-DeleteDialog .Dialog-Title',
    content: 'dialog.Exercises-DeleteDialog .Dialog-Content',
    confirmButton: '.Exercises-DeleteConfirm',
    cancelButton: '.Exercises-DeleteCancel'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  /** Подтверждение при любом исходе: кнопка окна называется по-разному. */
  async confirm(): Promise<void> {
    await this.findBySelector('confirmButton').click();
    await this.waitForHidden();
  }

  /** Нажимает кнопку окна по её подписи и не ждёт закрытия окна. */
  async clickButton(label: string): Promise<void> {
    await this.findBySelector('root').getByRole('button', { name: label, exact: true }).click();
  }

  async cancel(): Promise<void> {
    await this.findBySelector('cancelButton').click();
  }

  async expectOpen(): Promise<void> {
    await this.waitForVisible();
    await expect(this.findBySelector('root')).toHaveJSProperty('open', true);
  }

  async expectTitle(text: string): Promise<void> {
    await this.expectOpen();
    await expect(this.findBySelector('root')).toHaveAccessibleName(text);
    await expect(this.findBySelector('title')).toHaveText(text);
  }

  async expectText(text: string): Promise<void> {
    await expect(this.findBySelector('content')).toHaveText(text);
  }

  async expectConfirmLabel(label: string): Promise<void> {
    await expect(this.findBySelector('confirmButton')).toHaveText(label);
    await expect(this.findBySelector('confirmButton')).toBeEnabled();
  }

  async expectError(text: string): Promise<void> {
    await this.expectOpen();
    await expect(this.findBySelector('root').getByRole('alert')).toHaveText(text);
  }

  async expectCancelDisabled(): Promise<void> {
    await expect(this.findBySelector('cancelButton')).toHaveText('Отмена');
    await expect(this.findBySelector('cancelButton')).toBeDisabled();
  }

  async failDeletion(): Promise<void> {
    await this.routeDeletion(failWithServerError);
  }

  /** Ответ на удаление не приходит до конца сценария. */
  async delayDeletion(): Promise<void> {
    await this.routeDeletion(async () => {
      // Запрос остаётся без ответа.
    });
  }

  /** Ответ на удаление — ошибка сервера, но только после вызова возвращённой функции. */
  async failDeletionOnDemand(): Promise<() => void> {
    let respond: (() => void) | undefined;
    const requested = new Promise<void>(resolve => {
      respond = resolve;
    });
    await this.routeDeletion(async route => {
      await requested;
      await failWithServerError(route);
    });

    return () => respond?.();
  }

  private async routeDeletion(handle: (route: Route) => Promise<void>): Promise<void> {
    await this.page.route(EXERCISE_PATH, async route => {
      await (route.request().method() === 'DELETE' ? handle(route) : route.fallback());
    });
  }
}
