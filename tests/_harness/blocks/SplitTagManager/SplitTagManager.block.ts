import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage, Request } from 'playwright';

import { Block } from '../../classes/Block';

const SPLIT_TAGS_PATH = /^\/api\/clients\/[^/]+\/split-tags$/;
const SPLIT_TAG_USAGE_PATH = /^\/api\/clients\/[^/]+\/split-tags\/usage$/;

function matchesPath(url: string | URL, path: RegExp): boolean {
  return path.test(new URL(url).pathname);
}

function isRequest(request: Request, method: string, path: RegExp): boolean {
  return request.method() === method && matchesPath(request.url(), path);
}

const SERVER_ERROR = {
  status: 500,
  contentType: 'application/json',
  body: JSON.stringify({ error: 'Временная ошибка сервера' })
};

export class SplitTagManagerBlock extends Block {
  readonly selectors = {
    root: 'dialog.SplitTagManager',
    manage: '.ClientHub-Section_type_split .ClientHub-SplitButton[aria-label="Управление тегами"]',
    row: 'dialog.SplitTagManager .SplitTagManager-Row',
    rowActions: '.SplitTagManager-RowActions',
    empty: 'dialog.SplitTagManager .SplitTagManager-Empty',
    close: 'dialog.SplitTagManager .SplitTagManager-Close',
    renameForm: 'dialog.SplitTagManager .SplitTagManager-RenameForm',
    deleteConfirm: 'dialog.SplitTagManager .SplitTagManager-DeleteConfirm'
  } as const;

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  private get renameForm(): Locator {
    return this.findBySelector('renameForm');
  }

  private get renameInput(): Locator {
    return this.renameForm.getByLabel('Новое имя', { exact: true });
  }

  private get deleteConfirm(): Locator {
    return this.findBySelector('deleteConfirm');
  }

  private row(tag: string): Locator {
    return this.findBySelector('row').filter({
      has: this.page.locator('span').getByText(tag, { exact: true })
    });
  }

  async open(): Promise<void> {
    const manage = this.findBySelector('manage');
    await expect(manage).toBeEnabled();
    await manage.click();
    await this.expectOpen();
  }

  async expectOpen(): Promise<void> {
    await expect(this.findBySelector('root')).toBeVisible();
    await expect(this.findBySelector('root')).toHaveJSProperty('open', true);
  }

  async expectClosed(): Promise<void> {
    await expect(this.findBySelector('root')).toHaveCount(0);
  }

  async expectTags(tags: readonly string[]): Promise<void> {
    await this.expectOpen();
    await expect(this.findBySelector('row').locator(':scope > span')).toHaveText([...tags]);
  }

  private rowName(tag: string): Locator {
    return this.row(tag).locator(':scope > span');
  }

  // Слово показано целиком на одной строке, если его диапазон текста занимает один прямоугольник.
  async expectTagWordsUnbroken(tag: string): Promise<void> {
    await this.expectOpen();
    const name = this.rowName(tag);
    await expect(name).toHaveText(tag);
    const brokenWords = await name.evaluate(element => {
      const text = element.firstChild;
      if (text === null || text.nodeType !== text.TEXT_NODE) {
        throw new Error('Имя тега — не текстовый узел');
      }

      const broken: string[] = [];
      for (const match of (text.textContent ?? '').matchAll(/\S+/g)) {
        const range = element.ownerDocument.createRange();
        range.setStart(text, match.index);
        range.setEnd(text, match.index + match[0].length);
        if (range.getClientRects().length !== 1) {
          broken.push(match[0]);
        }
      }

      return broken;
    });
    expect(brokenWords).toEqual([]);
  }

  async expectTagActionsBelowName(tag: string): Promise<void> {
    await this.expectOpen();
    const name = await this.rowName(tag).boundingBox();
    const actions = await this.row(tag).locator(this.getSelector('rowActions')).boundingBox();
    if (name === null || actions === null) {
      throw new Error(`Имя или действия тега "${tag}" не показаны`);
    }

    expect(actions.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
  }

  async expectTagActions(tags: readonly string[]): Promise<void> {
    for (const tag of tags) {
      await expect(this.row(tag).getByRole('button')).toHaveText(['Переименовать', 'Удалить']);
    }
  }

  async expectEmpty(): Promise<void> {
    await this.expectOpen();
    await expect(this.findBySelector('empty')).toHaveText('Тегов пока нет');
    await expect(this.findBySelector('row')).toHaveCount(0);
  }

  async close(): Promise<void> {
    await this.findBySelector('close').click();
    await this.expectClosed();
  }

  async pressEscape(): Promise<void> {
    await this.expectOpen();
    await this.page.keyboard.press('Escape');
  }

  async openRename(tag: string): Promise<void> {
    await this.expectOpen();
    await this.row(tag).getByRole('button', { name: 'Переименовать', exact: true }).click();
    await expect(this.renameInput).toHaveValue(tag);
  }

  async fillRename(value: string): Promise<void> {
    await this.renameInput.fill(value);
  }

  async submitRename(status: number): Promise<void> {
    const [response] = await Promise.all([
      this.page.waitForResponse(result => isRequest(result.request(), 'PATCH', SPLIT_TAGS_PATH)),
      this.renameForm.getByRole('button', { name: 'Сохранить', exact: true }).click()
    ]);
    expect(response.status()).toBe(status);
  }

  async submitRenameWithoutRequest(): Promise<void> {
    let sent = 0;
    const listener = (request: Request): void => {
      if (isRequest(request, 'PATCH', SPLIT_TAGS_PATH)) {
        sent += 1;
      }
    };

    this.page.on('request', listener);
    try {
      await this.renameForm.getByRole('button', { name: 'Сохранить', exact: true }).click();
      await expect(this.renameForm.locator('.Input-Error')).toBeVisible();
    } finally {
      this.page.off('request', listener);
    }
    expect(sent).toBe(0);
  }

  async rename(tag: string, value: string): Promise<void> {
    await this.openRename(tag);
    await this.fillRename(value);
    await this.submitRename(200);
    await expect(this.renameForm).toHaveCount(0);
  }

  async expectRenameError(value: string, message: string): Promise<void> {
    await expect(this.renameForm).toBeVisible();
    await expect(this.renameInput).toHaveValue(value);
    await expect(this.renameForm.locator('.Input-Error')).toHaveText(message);
    await expect(this.renameForm.getByRole('button', { name: 'Сохранить', exact: true })).toBeEnabled();
  }

  async openDelete(tag: string): Promise<void> {
    await this.expectOpen();
    await this.row(tag).getByRole('button', { name: 'Удалить', exact: true }).click();
    await expect(this.deleteConfirm).toBeVisible();
  }

  private get deleteButton(): Locator {
    return this.deleteConfirm.getByRole('button', { name: 'Удалить', exact: true });
  }

  async submitDelete(status: number): Promise<void> {
    await expect(this.deleteButton).toBeEnabled();
    const [response] = await Promise.all([
      this.page.waitForResponse(result => isRequest(result.request(), 'DELETE', SPLIT_TAGS_PATH)),
      this.deleteButton.click()
    ]);
    expect(response.status()).toBe(status);
  }

  async delete(tag: string): Promise<void> {
    await this.openDelete(tag);
    await this.submitDelete(200);
    await expect(this.deleteConfirm).toHaveCount(0);
  }

  async cancelDelete(): Promise<void> {
    await this.deleteConfirm.getByRole('button', { name: 'Отмена', exact: true }).click();
    await expect(this.deleteConfirm).toHaveCount(0);
  }

  async retryUsage(): Promise<void> {
    await this.deleteConfirm.getByRole('button', { name: 'Повторить', exact: true }).click();
  }

  async expectDeleteConfirmText(text: string): Promise<void> {
    await expect(this.deleteConfirm).toBeVisible();
    await expect(this.deleteConfirm.locator('p').getByText(text, { exact: true })).toBeVisible();
  }

  async expectDeleteError(message: string): Promise<void> {
    await this.expectDeleteConfirmText(message);
    await expect(this.deleteButton).toBeEnabled();
  }

  async failNextMutation(method: 'PATCH' | 'DELETE'): Promise<void> {
    let failed = false;
    await this.page.route(
      url => matchesPath(url, SPLIT_TAGS_PATH),
      async route => {
        if (route.request().method() !== method || failed) {
          await route.continue();
          return;
        }

        failed = true;
        await route.fulfill(SERVER_ERROR);
      }
    );
  }

  async failFirstUsageLoad(): Promise<void> {
    let failed = false;
    await this.page.route(
      url => matchesPath(url, SPLIT_TAG_USAGE_PATH),
      async route => {
        if (route.request().method() !== 'GET' || failed) {
          await route.continue();
          return;
        }

        failed = true;
        await route.fulfill(SERVER_ERROR);
      }
    );
  }
}
