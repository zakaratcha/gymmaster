import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage, Request, Route } from 'playwright';

import type { CompletedWorkoutSessionSummary } from '../../../../src/services/workoutSessions/workoutSessions.models';
import { Block } from '../../classes/Block';
import { getBaseUrl } from '../../config/env';

const LIST_PATH = /\/api\/clients\/[^/]+\/workout-sessions$/;

/** Ключ запроса списка: значение splitTag или пустая строка для запроса без тега. */
const ALL_TAGS_KEY = '';

type RecentWorkoutsLoadControl = {
  installed: boolean;
  failing: boolean;
  readonly holding: Set<string>;
  readonly held: Map<string, Route[]>;
  readonly mocks: Map<string, readonly CompletedWorkoutSessionSummary[]>;
};

/**
 * Управление загрузкой списка между шагами сценария, пока страница открыта.
 * В dev-сборке StrictMode повторяет эффект, поэтому открытие экрана отправляет несколько запросов без тега:
 * ошибка, задержка и подмена действуют на все запросы с тем же splitTag.
 */
const loadControls = new WeakMap<PlaywrightPage, RecentWorkoutsLoadControl>();

function getLoadControl(page: PlaywrightPage): RecentWorkoutsLoadControl {
  const control = loadControls.get(page) ?? {
    installed: false,
    failing: false,
    holding: new Set<string>(),
    held: new Map<string, Route[]>(),
    mocks: new Map<string, readonly CompletedWorkoutSessionSummary[]>()
  };
  loadControls.set(page, control);
  return control;
}

function toKey(splitTag: string | undefined): string {
  return splitTag ?? ALL_TAGS_KEY;
}

function isListRequest(request: Request): boolean {
  return request.method() === 'GET' && LIST_PATH.test(new URL(request.url()).pathname);
}

function readRequestKey(request: Request): string {
  return new URL(request.url()).searchParams.get('splitTag') ?? ALL_TAGS_KEY;
}

async function respond(control: RecentWorkoutsLoadControl, route: Route, key: string): Promise<void> {
  const mocked = control.mocks.get(key);
  if (mocked === undefined) {
    await route.fallback();
    return;
  }

  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ workoutSessions: mocked })
  });
}

export class RecentWorkoutsBlock extends Block {
  readonly selectors = {
    root: '.RecentWorkouts',
    title: '.RecentWorkouts-Header h1',
    back: '.RecentWorkouts-Header a',
    filter: '.RecentWorkouts-Filter',
    filterOption: '.RecentWorkouts-Filter .Radio-Label',
    row: '.RecentWorkouts-Row',
    empty: '.RecentWorkouts-Empty',
    error: '.RecentWorkouts-Error',
    retry: '.RecentWorkouts-Error button',
    loading: '.RecentWorkouts-Loading'
  } as const;

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  private async installRoute(): Promise<RecentWorkoutsLoadControl> {
    const control = getLoadControl(this.page);
    if (control.installed) {
      return control;
    }

    control.installed = true;
    await this.page.route(
      url => LIST_PATH.test(url.pathname),
      async route => {
        const request = route.request();
        if (!isListRequest(request)) {
          await route.fallback();
          return;
        }

        const key = readRequestKey(request);
        if (control.failing) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Временная ошибка сервера' })
          });
          return;
        }

        if (control.holding.has(key)) {
          control.held.set(key, [...(control.held.get(key) ?? []), route]);
          return;
        }

        await respond(control, route, key);
      }
    );

    return control;
  }

  private waitForListResponse(splitTag?: string): ReturnType<PlaywrightPage['waitForResponse']> {
    const key = toKey(splitTag);
    return this.page.waitForResponse(
      response => isListRequest(response.request()) && readRequestKey(response.request()) === key
    );
  }

  private filterRadio(name: string): Locator {
    return this.findBySelector('filter').getByRole('radio', { name, exact: true });
  }

  private async readRowParts(index: number): Promise<readonly string[]> {
    const texts = await this.findBySelector('row').allTextContents();
    return texts.map(text => text.split(' · ')[index] ?? '');
  }

  async open(clientId: string): Promise<void> {
    await this.openWithoutWaiting(clientId);
    await this.waitForReady();
  }

  async openWithoutWaiting(clientId: string): Promise<void> {
    const url = new URL(`/clients/${encodeURIComponent(clientId)}/workouts`, `${getBaseUrl()}/`).href;
    await this.page.goto(url);
    await this.waitForVisible();
  }

  async waitForReady(): Promise<void> {
    await this.waitForVisible();
    await expect(this.findBySelector('loading')).toHaveCount(0);
    await this.page
      .locator('.RecentWorkouts-List, .RecentWorkouts-Empty, .RecentWorkouts-Error')
      .first()
      .waitFor({ state: 'visible' });
  }

  async expectTitle(title: string): Promise<void> {
    await expect(this.findBySelector('title')).toHaveText(title);
  }

  async expectRowTags(tags: readonly string[]): Promise<void> {
    await this.waitForReady();
    await expect.poll(async () => await this.readRowParts(1)).toEqual(tags);
  }

  async expectRowDates(dates: readonly string[]): Promise<void> {
    await this.waitForReady();
    await expect.poll(async () => await this.readRowParts(0)).toEqual(dates);
  }

  async expectRow(text: string): Promise<void> {
    await this.waitForReady();
    await expect(this.findBySelector('row')).toHaveText([text]);
  }

  /** Единственная строка списка без проверки даты. */
  async expectRowSummary(splitTag: string, summary: string): Promise<void> {
    await this.waitForReady();
    await expect(this.findBySelector('row')).toHaveCount(1);
    await expect(this.findBySelector('row')).toContainText(` · ${splitTag} · ${summary}`);
  }

  async expectFilterOptions(options: readonly string[]): Promise<void> {
    await this.waitForReady();
    await expect(this.findBySelector('filterOption')).toHaveText([...options]);
  }

  async expectEmpty(text: string): Promise<void> {
    await this.waitForReady();
    await expect(this.findBySelector('empty')).toHaveText(text);
  }

  async expectLoading(): Promise<void> {
    await expect(this.findBySelector('loading')).toBeVisible();
    await expect(this.findBySelector('row')).toHaveCount(0);
  }

  async selectTag(splitTag: string): Promise<void> {
    const [response] = await Promise.all([this.waitForListResponse(splitTag), this.filterRadio(splitTag).check()]);
    expect(response.status()).toBe(200);
    await this.waitForReady();
  }

  async selectTagWithoutWaiting(splitTag: string): Promise<void> {
    const control = getLoadControl(this.page);
    await this.filterRadio(splitTag).check();
    await expect.poll(() => control.held.get(toKey(splitTag))?.length ?? 0).toBeGreaterThan(0);
  }

  async selectAll(): Promise<void> {
    const [response] = await Promise.all([this.waitForListResponse(), this.filterRadio('Все').check()]);
    expect(response.status()).toBe(200);
    await this.waitForReady();
  }

  async openRow(splitTag: string): Promise<void> {
    await this.waitForReady();
    await this.findBySelector('row')
      .filter({ hasText: ` · ${splitTag} · ` })
      .getByRole('link')
      .click();
    await expect(this.page).toHaveURL(/\/workouts\/[^/]+\/[^/]+$/);
  }

  async clickBack(): Promise<void> {
    await this.findBySelector('back').click();
    await expect(this.page).toHaveURL(/\/clients\/[^/]+$/);
  }

  async mockList(splitTag: string | undefined, sessions: readonly CompletedWorkoutSessionSummary[]): Promise<void> {
    const control = await this.installRoute();
    control.mocks.set(toKey(splitTag), sessions);
  }

  async failLoadsUntilRetry(): Promise<void> {
    const control = await this.installRoute();
    control.failing = true;
  }

  async retry(): Promise<void> {
    await expect(this.findBySelector('error')).toContainText('Не удалось загрузить тренировки');
    getLoadControl(this.page).failing = false;
    const [response] = await Promise.all([this.waitForListResponse(), this.findBySelector('retry').click()]);
    expect(response.status()).toBe(200);
    await this.waitForReady();
  }

  async holdLoads(splitTag?: string): Promise<void> {
    const control = await this.installRoute();
    control.holding.add(toKey(splitTag));
  }

  /** Отпускает задержанные запросы и ждёт, пока страница получит и обработает ответ. */
  async releaseHeldLoads(splitTag?: string): Promise<void> {
    const control = getLoadControl(this.page);
    const key = toKey(splitTag);
    await expect.poll(() => control.held.get(key)?.length ?? 0).toBeGreaterThan(0);
    control.holding.delete(key);
    const routes = control.held.get(key) ?? [];
    control.held.delete(key);

    const response = this.waitForListResponse(splitTag);
    for (const route of routes) {
      await respond(control, route, key);
    }

    const released = await response;
    await released.finished();
    // Ответ получен браузером; кадр отрисовки даёт странице применить его, прежде чем сценарий проверит экран.
    await this.page.evaluate(async () => {
      await new Promise<void>(resolve => {
        globalThis.requestAnimationFrame(() => {
          globalThis.setTimeout(resolve, 0);
        });
      });
    });
  }
}
