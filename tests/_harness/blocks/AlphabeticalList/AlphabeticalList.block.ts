import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';

/**
 * Список по алфавиту внутри корня вызывающего блока. Строку находит по элементу с именем,
 * который рисует вызывающий блок (`nameSelector`).
 */
export class AlphabeticalListBlock extends Block {
  readonly selectors = {
    root: '.AlphabeticalList',
    item: '.AlphabeticalList-Item',
    highlightedItem: '.AlphabeticalList-Item_highlighted'
  };

  constructor(
    page: PlaywrightPage,
    parent: Locator,
    private readonly nameSelector: string
  ) {
    super(page, parent);
  }

  item(name: string): Locator {
    return this.findBySelector('root')
      .locator(this.selectors.item)
      .filter({ has: this.page.locator(this.nameSelector).getByText(name, { exact: true }) });
  }

  /** Подсвеченные строки во всём корне вызывающего блока, а не только в этом списке. */
  highlightedItems(): Locator {
    return this.findAllBySelector('highlightedItem');
  }

  async expectInViewport(name: string): Promise<void> {
    await expect(this.item(name)).toBeInViewport();
  }

  /** Однократная проверка без повтора: строка уже целиком в окне. */
  async expectInViewportNow(name: string): Promise<void> {
    const box = await this.item(name).evaluate(element => {
      const rect = element.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, viewportHeight: element.ownerDocument.documentElement.clientHeight };
    });
    expect(box.top, 'верх строки в окне').toBeGreaterThanOrEqual(0);
    expect(box.bottom, 'низ строки в окне').toBeLessThanOrEqual(box.viewportHeight);
  }

  /** Строка подсвечена и она единственная подсвеченная. */
  async expectHighlighted(name: string): Promise<void> {
    const highlighted = this.highlightedItems();
    await expect(highlighted).toHaveCount(1);
    await expect(highlighted.locator(this.nameSelector)).toHaveText(name);
  }

  async expectNotHighlighted(name: string): Promise<void> {
    await expect(this.item(name)).toHaveCount(1);
    await expect(this.item(name).and(this.page.locator(this.selectors.highlightedItem))).toHaveCount(0);
  }

  async expectNoneHighlighted(): Promise<void> {
    await expect(this.highlightedItems()).toHaveCount(0);
  }

  async expectHighlightWithoutMotion(name: string): Promise<void> {
    await this.expectHighlighted(name);
    const style = await this.item(name).evaluate(element => {
      const computed = element.ownerDocument.defaultView?.getComputedStyle(element);
      return { transitionDuration: computed?.transitionDuration ?? '', animationName: computed?.animationName ?? '' };
    });
    for (const duration of style.transitionDuration.split(',')) {
      expect(duration.trim(), 'длительность перехода подсветки').toBe('0s');
    }
    expect(style.animationName).toBe('none');
  }
}
