import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';

/** Область касания кнопки по требованию `shell/dialog`, px. */
const TAP_TARGET_PX = 44;

type Rect = {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
};

type TitleLayout = {
  readonly lines: readonly Rect[];
  readonly close: Rect;
};

function intersects(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/** Открытое модальное окно приложения: в каждый момент открыто одно. */
export class DialogBlock extends Block {
  readonly selectors = {
    root: 'dialog[open]',
    close: 'dialog[open] .Dialog-Close',
    title: 'dialog[open] .Dialog-Title',
    historyHeader: 'dialog[open] .ExerciseHistory-Header'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async clickClose(): Promise<void> {
    await this.findBySelector('close').click();
  }

  async expectCloseDisabled(): Promise<void> {
    const close = this.findBySelector('close');
    await expect(close).toHaveAccessibleName('Закрыть');
    await expect(close).toBeDisabled();
  }

  /**
   * Два Escape подряд, пока закрытие недоступно. Сначала ждёт, что крестик заблокирован, а фокус ушёл с нажатой
   * кнопки на `body`: раньше нажатие опередило бы запрос или попало бы в окно, а не мимо него.
   */
  async pressEscapeTwiceWhileLocked(): Promise<void> {
    await this.expectCloseDisabled();
    await expect(this.page.locator('body')).toBeFocused();
    await this.page.keyboard.press('Escape');
    await this.page.keyboard.press('Escape');
  }

  async expectCloseTapTarget(): Promise<void> {
    await this.expectTapTarget(this.findBySelector('close'));
  }

  /** У окна истории во вкладке тренировки крестика `Dialog` нет: «Закрыть» стоит в шапке `ExerciseHistory`. */
  async expectHistoryCloseTapTarget(): Promise<void> {
    await this.expectTapTarget(
      this.findBySelector('historyHeader').getByRole('button', { name: 'Закрыть', exact: true })
    );
  }

  async expectTitle(text: string): Promise<void> {
    await expect(this.findBySelector('title')).toHaveText(text);
  }

  /** Сравниваются строки текста заголовка, а не бокс `h2`: блочный заголовок с отступами занимает всю ширину окна. */
  async expectTitleLinesClearOfClose(): Promise<void> {
    await expect(this.findBySelector('close')).toBeVisible();
    const layout = await this.findBySelector('root').evaluate((root): TitleLayout => {
      const title = root.querySelector('.Dialog-Title');
      const close = root.querySelector('.Dialog-Close');
      if (title === null || close === null) {
        throw new Error('В окне нет заголовка или крестика');
      }

      const range = root.ownerDocument.createRange();
      range.selectNodeContents(title);
      const { left, top, right, bottom } = close.getBoundingClientRect();
      return {
        lines: Array.from(range.getClientRects(), line => ({
          left: line.left,
          top: line.top,
          right: line.right,
          bottom: line.bottom
        })).filter(line => line.right > line.left),
        close: { left, top, right, bottom }
      };
    });

    expect(layout.lines.length, 'у заголовка окна нет строк текста').toBeGreaterThan(0);
    const overlapping = layout.lines.filter(line => intersects(line, layout.close));
    expect(overlapping, 'строки заголовка, которые заходят под крестик').toEqual([]);
  }

  private async expectTapTarget(button: Locator): Promise<void> {
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(TAP_TARGET_PX);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(TAP_TARGET_PX);
  }
}
