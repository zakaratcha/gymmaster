import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage } from 'playwright';

import { Block } from '../../classes/Block';

export class ActiveWorkoutTabsBlock extends Block {
  readonly selectors = {
    root: '.ActiveWorkoutTabs',
    skeleton: '.TabsSkeleton',
    tab: '.ActiveWorkoutTabs-Tab',
    tabName: '.ActiveWorkoutTabs-TabName',
    activeTabName: '.ActiveWorkoutTabs-Tab_active .ActiveWorkoutTabs-TabName',
    loading: '.ActiveWorkoutTabs-Loading',
    error: '.ActiveWorkoutTabs-Error',
    errorText: '.ActiveWorkoutTabs-Error p',
    retry: '.ActiveWorkoutTabs-Error .Button',
    bottomNav: '.Shell-BottomNav'
  };

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async waitForTabs(names: readonly string[]): Promise<void> {
    await this.waitForVisible();
    await expect(this.findAllBySelector('tabName')).toHaveText([...names]);
  }

  override async waitForHidden(): Promise<void> {
    await expect(this.page.locator('.ActiveWorkoutTabs, .TabsSkeleton')).toHaveCount(0);
  }

  async tabNames(): Promise<string[]> {
    const texts = await this.findAllBySelector('tabName').allTextContents();
    return texts.map(text => text.trim());
  }

  private tabByName(name: string): Locator {
    return this.findAllBySelector('tab').filter({
      has: this.page.locator(this.selectors.tabName, { hasText: name })
    });
  }

  async openTab(name: string): Promise<void> {
    await this.tabByName(name).first().click();
  }

  // Точка идущей тренировки — псевдоэлемент: иначе, чем по вычисленным стилям, её не увидеть.
  async expectLiveDot(name: string): Promise<void> {
    const tab = this.tabByName(name);
    await expect(tab).toBeVisible();
    const dot = await tab.evaluate(element => {
      const style = element.ownerDocument.defaultView?.getComputedStyle(element, '::before');
      return { content: style?.content ?? 'none', width: Number.parseFloat(style?.width ?? '0') };
    });
    expect(dot.content).not.toBe('none');
    expect(dot.width).toBeGreaterThan(0);
  }

  // Без точки у `::before` нет содержимого; ширина без содержимого — `auto`, то есть не число.
  async expectNoLiveDot(name: string): Promise<void> {
    const tab = this.tabByName(name);
    await expect(tab).toBeVisible();
    const dot = await tab.evaluate(element => {
      const style = element.ownerDocument.defaultView?.getComputedStyle(element, '::before');
      return { content: style?.content ?? 'none', width: Number.parseFloat(style?.width ?? '0') };
    });
    expect(dot.content === 'none' || dot.width === 0).toBe(true);
  }

  async openHome(): Promise<void> {
    await this.openTab('Главная');
  }

  async activeTabName(): Promise<string> {
    const text = await this.findBySelector('activeTabName').textContent();
    return text?.trim() ?? '';
  }

  async expectBottomNavVisible(): Promise<void> {
    await expect(this.findBySelector('bottomNav')).toBeVisible();
  }

  async expectBottomNavHidden(): Promise<void> {
    await expect(this.findBySelector('bottomNav')).toHaveCount(0);
  }

  async failLoad(): Promise<void> {
    await this.page.route(/\/api\/workout-sessions\/active$/, async route => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Временная ошибка сервера' })
      });
    });
  }

  async restoreLoad(): Promise<void> {
    await this.page.unroute(/\/api\/workout-sessions\/active$/);
  }

  async reload(): Promise<void> {
    await this.page.reload();
  }

  async expectError(): Promise<void> {
    await expect(this.findBySelector('error')).toBeVisible();
    await expect(this.findBySelector('errorText')).toHaveText(/\S/);
    await expect(this.findBySelector('retry')).toBeEnabled();
  }

  async retry(): Promise<void> {
    await this.findBySelector('retry').click();
    await expect(this.findBySelector('error')).toHaveCount(0);
  }
}
