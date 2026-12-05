import { expect } from '@playwright/test';
import type { Page as PlaywrightPage } from 'playwright';

import { getBaseUrl } from '../config/env';
import { Block, type BlockSelectors } from './Block';

// Свежий браузер грузит все модули Vite с нуля; при нехватке памяти на машине это изредка дольше 5 с.
const OPEN_VISIBLE_TIMEOUT_MS = 15_000;

export abstract class Page<S extends BlockSelectors = BlockSelectors> extends Block<S> {
  abstract readonly url: string;
  abstract readonly title: string;

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async open(urlExtras = ''): Promise<void> {
    const base = getBaseUrl();
    const path = this.url === '/' ? '/' : this.url;
    const url = new URL(path + urlExtras, `${base}/`).href;
    await this.page.goto(url);
    await expect(this.findBySelector('root')).toBeVisible({ timeout: OPEN_VISIBLE_TIMEOUT_MS });
  }

  async testUrl(): Promise<void> {
    const base = getBaseUrl();
    const expected = new URL(this.url === '/' ? '/' : this.url, `${base}/`).href;
    await expect(this.page).toHaveURL(expected);
  }
}
