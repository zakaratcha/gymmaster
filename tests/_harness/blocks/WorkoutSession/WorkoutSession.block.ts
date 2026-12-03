import { expect } from '@playwright/test';
import type { Locator, Page as PlaywrightPage, Route } from 'playwright';

import { Block } from '../../classes/Block';

const COMPLETE_PATH = /\/api\/clients\/[^/]+\/workout-sessions\/[^/]+\/complete$/;
const SESSION_PATH = /\/api\/clients\/[^/]+\/workout-sessions\/[^/]+$/;
const PHRASE_PREFIX = 'Это как ';

export class WorkoutSessionBlock extends Block {
  readonly selectors = {
    root: '.WorkoutSession',
    form: '.WorkoutSession-Form',
    errorBlock: '.WorkoutSession-ErrorBlock',
    error: '.WorkoutSession-Error',
    status: '.WorkoutSession-Status',
    success: '.WorkoutSession-Success',
    exerciseCard: '.WorkoutSession-ExerciseCard',
    exerciseTitle: '.WorkoutSession-ExerciseHeader strong',
    exerciseSelect: '.WorkoutSession-ExerciseSelect',
    addExercise: '.WorkoutSession-AddExercise button',
    setRow: '.WorkoutSession-SetRow',
    setValue: '.WorkoutSession-SetValue',
    save: '.WorkoutSession-Save',
    complete: '.WorkoutSession-Complete',
    completeDialog: '.WorkoutSession-CompleteDialog',
    cancel: '.WorkoutSession-Cancel',
    cancelDialog: '.WorkoutSession-CancelDialog',
    previous: '.WorkoutSession-Previous',
    split: '.WorkoutSession-Split'
  } as const;

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  get form(): Locator {
    return this.findBySelector('form');
  }

  get completeDialog(): Locator {
    return this.findBySelector('completeDialog');
  }

  async waitForReady(): Promise<void> {
    await this.waitForVisible();
    await this.page
      .locator('.WorkoutSession-Form, .WorkoutSession-ErrorBlock, .WorkoutComparison')
      .first()
      .waitFor({ state: 'visible' });
  }

  async expectSplitTag(splitTag: string): Promise<void> {
    await expect(this.findBySelector('split')).toHaveText(splitTag);
  }

  async fillSet(exercisePosition: number, setPosition: number, reps: string, weightKg: string): Promise<void> {
    const card = this.findBySelector('exerciseCard').nth(exercisePosition);
    const inputs = card.locator('.WorkoutSession-SetRow input[type="number"]');
    await inputs.nth(setPosition * 2).fill(reps);
    await inputs.nth(setPosition * 2 + 1).fill(weightKg);
  }

  async addSet(exercisePosition: number): Promise<void> {
    await this.page
      .getByRole('button', { name: `Добавить подход в упражнение ${exercisePosition + 1}`, exact: true })
      .click();
  }

  async removeSet(exercisePosition: number, setPosition: number): Promise<void> {
    await this.page
      .getByRole('button', {
        name: `Удалить подход ${setPosition + 1} у упражнения ${exercisePosition + 1}`,
        exact: true
      })
      .click();
  }

  async addExercise(exerciseName: string): Promise<void> {
    const before = await this.exerciseCount();
    await this.findBySelector('exerciseSelect').selectOption({ label: exerciseName });
    await this.findBySelector('addExercise').click();
    await expect(this.findBySelector('exerciseCard')).toHaveCount(before + 1);
  }

  async removeExercise(exercisePosition: number): Promise<void> {
    const before = await this.exerciseCount();
    const card = this.findBySelector('exerciseCard').nth(exercisePosition);
    const names = await this.exerciseNames();
    const exerciseName = names[exercisePosition];
    if (exerciseName === undefined) {
      throw new Error(`Нет упражнения в позиции ${exercisePosition + 1}`);
    }

    await card.getByRole('button', { name: `Удалить упражнение ${exerciseName}`, exact: true }).click();
    await expect(this.findBySelector('exerciseCard')).toHaveCount(before - 1);
  }

  async moveExercise(exercisePosition: number, direction: 'up' | 'down'): Promise<void> {
    const card = this.findBySelector('exerciseCard').nth(exercisePosition);
    const names = await this.exerciseNames();
    const exerciseName = names[exercisePosition];
    if (exerciseName === undefined) {
      throw new Error(`Нет упражнения в позиции ${exercisePosition + 1}`);
    }

    const directionLabel = direction === 'up' ? 'вверх' : 'вниз';
    await card
      .getByRole('button', { name: `Переместить упражнение ${exerciseName} ${directionLabel}`, exact: true })
      .click();
  }

  async exerciseNames(): Promise<string[]> {
    const titles = this.findBySelector('exerciseTitle');
    const contents = await titles.allTextContents();
    return contents.map(title => title.replace(/^\d+\.\s*/, '').trim());
  }

  private async exerciseCount(): Promise<number> {
    return await this.findBySelector('exerciseCard').count();
  }

  async expectExerciseOrder(names: readonly string[]): Promise<void> {
    await expect(this.findBySelector('exerciseCard')).toHaveCount(names.length);
    await expect.poll(() => this.exerciseNames()).toEqual([...names]);
  }

  async failNextSave(status: number): Promise<void> {
    await this.page.route(/\/api\/clients\/[^/]+\/workout-sessions\/[^/]+$/, async route => {
      if (route.request().method() !== 'PATCH') {
        await route.continue();
        return;
      }

      await route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Временная ошибка сервера' })
      });
    });
  }

  async saveFacts(status: number): Promise<void> {
    const response = this.page.waitForResponse(response => {
      const url = new URL(response.url());
      return (
        response.request().method() === 'PATCH' && /\/api\/clients\/[^/]+\/workout-sessions\/[^/]+$/.test(url.pathname)
      );
    });

    const [saved] = await Promise.all([response, this.findBySelector('save').click()]);
    expect(saved.status()).toBe(status);
  }

  async saveFactsWithoutRequest(): Promise<void> {
    await this.findBySelector('save').click();
  }

  async expectSaveSuccess(): Promise<void> {
    await expect(this.findBySelector('success')).toBeVisible();
    await expect(this.findBySelector('success')).toHaveText(/\S/);
  }

  async expectFormError(): Promise<void> {
    await expect(this.findBySelector('error')).toBeVisible();
    await expect(this.findBySelector('error')).toHaveText(/\S/);
    await expect(this.findBySelector('save')).toBeEnabled();
  }

  async expectSetInputs(exercisePosition: number, setPosition: number, reps: string, weightKg: string): Promise<void> {
    const inputs = this.findBySelector('exerciseCard')
      .nth(exercisePosition)
      .locator('.WorkoutSession-SetRow')
      .nth(setPosition)
      .locator('input[type="number"]');
    await expect(inputs.nth(0)).toHaveValue(reps);
    await expect(inputs.nth(1)).toHaveValue(weightKg);
  }

  async completeAndWaitForResult(): Promise<void> {
    const patchResponse = this.page.waitForResponse(response => {
      const url = new URL(response.url());
      return (
        response.request().method() === 'PATCH' && /\/api\/clients\/[^/]+\/workout-sessions\/[^/]+$/.test(url.pathname)
      );
    });
    const completeResponse = this.page.waitForResponse(response => {
      const url = new URL(response.url());
      return response.request().method() === 'POST' && COMPLETE_PATH.test(url.pathname);
    });

    await this.openCompleteDialog();
    const [savedResponse, completedResponse] = await Promise.all([
      patchResponse,
      completeResponse,
      this.completeDialogButton('Завершить и сохранить').click()
    ]);
    expect(savedResponse.status()).toBe(200);
    expect(completedResponse.status()).toBe(200);
    await expect(this.page).not.toHaveURL(/\/workouts\/[^/]+\/[^/]+$/);
  }

  private completeDialogButton(name: 'Отмена' | 'Завершить и сохранить'): Locator {
    return this.findBySelector('completeDialog').getByRole('button', { name, exact: true });
  }

  private summaryValue(label: string): Locator {
    return this.findBySelector('completeDialog')
      .locator('.WorkoutSession-MetaRow')
      .filter({ has: this.page.getByText(label, { exact: true }) })
      .locator('span')
      .nth(1);
  }

  private summaryPhrase(): Locator {
    return this.findBySelector('completeDialog').locator('p', { hasText: PHRASE_PREFIX });
  }

  async openCompleteDialog(): Promise<void> {
    await this.findBySelector('complete').click();
  }

  async cancelCompleteDialog(): Promise<void> {
    await this.completeDialogButton('Отмена').click();
    await this.expectCompleteDialogClosed();
  }

  async clickConfirmCompleteDialog(): Promise<void> {
    await this.completeDialogButton('Завершить и сохранить').click();
  }

  async confirmCompleteDialog(): Promise<void> {
    const dialog = this.findBySelector('completeDialog');
    await this.clickConfirmCompleteDialog();
    await expect
      .poll(async () => (await dialog.count()) === 0 || (await dialog.locator(this.getSelector('error')).count()) > 0)
      .toBe(true);
  }

  async expectCompleteDialogOpen(): Promise<void> {
    await expect(this.findBySelector('completeDialog')).toBeVisible();
  }

  async expectCompleteDialogClosed(): Promise<void> {
    await expect(this.findBySelector('completeDialog')).toHaveCount(0);
  }

  async expectCompleteDialogError(message: string): Promise<void> {
    const dialog = this.findBySelector('completeDialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(this.getSelector('error'))).toHaveText(message);
  }

  async expectCompleteDialogButtonsDisabled(): Promise<void> {
    await expect(this.completeDialogButton('Отмена')).toBeDisabled();
    await expect(this.completeDialogButton('Завершить и сохранить')).toBeDisabled();
  }

  async expectSummaryDuration(): Promise<void> {
    await expect(this.summaryValue('Длительность')).toHaveText(/^\d{2}:\d{2}$|^\d+ ч \d{2} мин$/);
  }

  async expectSummaryPlanCompletion(value: string): Promise<void> {
    await expect(this.summaryValue('Выполнение плана')).toHaveText(value);
  }

  async expectSummaryVolume(value: string): Promise<void> {
    await expect(this.summaryValue('Объём')).toHaveText(value);
  }

  async expectSummaryPhrase(): Promise<void> {
    await expect(this.summaryPhrase()).toHaveText(new RegExp(String.raw`^${PHRASE_PREFIX}\S`));
  }

  async expectNoSummaryPhrase(): Promise<void> {
    await expect(this.findBySelector('completeDialog')).toBeVisible();
    await expect(this.summaryValue('Объём')).toBeVisible();
    await expect(this.summaryPhrase()).toHaveCount(0);
  }

  async expectSummaryPhraseNumber(): Promise<void> {
    await expect(this.summaryPhrase()).toHaveText(new RegExp(String.raw`^${PHRASE_PREFIX}\d+(,\d)? \S`));
  }

  async failNextComplete(status: number): Promise<void> {
    let failed = false;
    await this.page.route(COMPLETE_PATH, async route => {
      if (route.request().method() !== 'POST' || failed) {
        await route.continue();
        return;
      }

      failed = true;
      await route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Временная ошибка сервера' })
      });
    });
  }

  async delayNextComplete(): Promise<void> {
    const held: Route[] = [];
    await this.page.route(COMPLETE_PATH, async route => {
      if (route.request().method() !== 'POST' || held.length > 0) {
        await route.continue();
        return;
      }

      held.push(route);
    });
  }

  private cancelDialogButton(name: 'Вернуться к тренировке' | 'Отменить тренировку'): Locator {
    return this.findBySelector('cancelDialog').getByRole('button', { name, exact: true });
  }

  async openCancelDialog(): Promise<void> {
    await this.findBySelector('cancel').click();
  }

  async returnFromCancelDialog(): Promise<void> {
    await this.cancelDialogButton('Вернуться к тренировке').click();
    await this.expectCancelDialogClosed();
  }

  async clickConfirmCancelDialog(): Promise<void> {
    await this.cancelDialogButton('Отменить тренировку').click();
  }

  async confirmCancelDialog(): Promise<void> {
    const response = this.page.waitForResponse(
      result => result.request().method() === 'DELETE' && SESSION_PATH.test(new URL(result.url()).pathname)
    );

    await Promise.all([response, this.clickConfirmCancelDialog()]);
    await expect(this.page).not.toHaveURL(/\/workouts\/[^/]+\/[^/]+$/);
  }

  async expectCancelDialogOpen(): Promise<void> {
    await expect(this.findBySelector('cancelDialog')).toBeVisible();
  }

  async expectCancelDialogClosed(): Promise<void> {
    await expect(this.findBySelector('cancelDialog')).toHaveCount(0);
  }

  async expectCancelDialogError(message: string): Promise<void> {
    await this.expectCancelDialogOpen();
    await expect(this.findBySelector('cancelDialog').locator(this.getSelector('error'))).toHaveText(message);
  }

  async expectCancelDialogButtonsDisabled(): Promise<void> {
    await expect(this.cancelDialogButton('Вернуться к тренировке')).toBeDisabled();
    await expect(this.cancelDialogButton('Отменить тренировку')).toBeDisabled();
  }

  async expectNoCancelButton(): Promise<void> {
    await this.waitForReady();
    await expect(this.findBySelector('cancel')).toHaveCount(0);
  }

  async failNextCancel(status: number): Promise<void> {
    let failed = false;
    await this.page.route(SESSION_PATH, async route => {
      if (route.request().method() !== 'DELETE' || failed) {
        await route.continue();
        return;
      }

      failed = true;
      await route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Временная ошибка сервера' })
      });
    });
  }

  async delayNextCancel(): Promise<void> {
    const held: Route[] = [];
    await this.page.route(SESSION_PATH, async route => {
      if (route.request().method() !== 'DELETE' || held.length > 0) {
        await route.continue();
        return;
      }

      held.push(route);
    });
  }

  async expectNoFormError(): Promise<void> {
    await expect(this.findBySelector('form')).toBeVisible();
    await expect(this.findBySelector('form').locator(this.getSelector('error'))).toHaveCount(0);
  }

  // Запрос идёт с cookie браузера: отдельный вход через API отозвал бы его сессию.
  async cancelCurrentViaApi(): Promise<void> {
    const url = new URL(this.page.url());
    const match = /^\/workouts\/(?<clientId>[^/]+)\/(?<sessionId>[^/]+)$/.exec(url.pathname);
    const clientId = match?.groups?.clientId;
    const sessionId = match?.groups?.sessionId;
    if (clientId === undefined || sessionId === undefined) {
      throw new Error('Страница не является экраном тренировки');
    }

    const response = await this.page.request.delete(
      `${url.origin}/api/clients/${clientId}/workout-sessions/${sessionId}`
    );
    expect(response.status()).toBe(204);
  }

  async expectInProgress(): Promise<void> {
    await this.waitForReady();
    await expect(this.findBySelector('status')).toHaveText('В процессе');
    await expect(this.findBySelector('form')).toBeVisible();
  }

  async expectFormErrorText(message: string): Promise<void> {
    await expect(this.findBySelector('form').locator(this.getSelector('error'))).toHaveText(message);
  }

  async reload(): Promise<void> {
    await this.page.reload();
    await this.waitForReady();
  }

  async expectCompleted(): Promise<void> {
    await this.waitForReady();
    await expect(this.findBySelector('status')).toHaveText('Завершена');
  }

  async expectReadonlyFact(exerciseName: string, reps: number, weightKg: number): Promise<void> {
    const card = this.findBySelector('exerciseCard').filter({ hasText: exerciseName });
    await expect(card).toHaveCount(1);
    const values = card.locator('.WorkoutSession-SetValue');
    await expect(values.nth(0)).toHaveText(`${reps} повт.`);
    await expect(values.nth(1)).toHaveText(`${weightKg} кг`);
  }

  async expectPreviousTransition(splitTag: string): Promise<void> {
    const previous = this.findBySelector('previous');
    await expect(previous).toBeVisible();
    await expect(previous).toContainText(`С прошлой „${splitTag}“`);
    await expect(previous).toContainText(/\(\d{2}\.\d{2}\.\d{4}\)/);
    await expect(previous.getByRole('link', { name: 'Подробнее', exact: true })).toBeVisible();
  }

  async openExerciseHistory(exerciseName: string): Promise<void> {
    const card = this.findBySelector('exerciseCard').filter({ hasText: exerciseName });
    await card.getByRole('button', { name: `История упражнения ${exerciseName}`, exact: true }).click();
  }

  async expectHistoryOverlay(): Promise<void> {
    await expect(this.page.getByRole('dialog', { name: 'История упражнения' })).toBeVisible();
    await expect(this.findBySelector('form')).toBeVisible();
    await expect(this.page).toHaveURL(/\/workouts\/[^/]+\/[^/]+$/);
  }

  async expectSaveSuccessHidden(): Promise<void> {
    await expect(this.findBySelector('success')).toHaveCount(0);
  }

  async expectNoPreviousTransition(): Promise<void> {
    await expect(this.findBySelector('previous')).toHaveCount(0);
  }

  async openPrevious(splitTag: string): Promise<void> {
    await this.expectPreviousTransition(splitTag);
    await this.findBySelector('previous').getByRole('link', { name: 'Подробнее', exact: true }).click();
    await expect(this.page).toHaveURL(/\/workouts\/[^/]+\/[^/]+\/previous$/);
  }
}
