import { expect } from '@playwright/test';
import type { Page as PlaywrightPage, Request } from 'playwright';

import { Block } from '../../classes/Block';

// Создание — POST `/api/clients/<id>/plans`, правка — PATCH `/api/clients/<id>/plans/<planId>`.
const PLANS_PATH = /^\/api\/clients\/[^/]+\/plans(?:\/.*)?$/;

function isPlanWrite(request: Request): boolean {
  return request.method() !== 'GET' && PLANS_PATH.test(new URL(request.url()).pathname);
}

export class PlannedWorkoutEditorBlock extends Block {
  readonly selectors = {
    root: '.PlannedWorkoutEditor',
    form: '.PlannedWorkoutEditor-Form',
    date: '.PlannedWorkoutEditor-Form #planned-date',
    dateWarning: '.PlannedWorkoutEditor-DateWarning',
    tag: '.PlannedWorkoutEditor-Form #split-tag',
    exerciseSelect: '.PlannedWorkoutEditor-ExerciseSelect',
    addExercise: '.PlannedWorkoutEditor-AddExercise button',
    save: '.PlannedWorkoutEditor-Save',
    error: '.PlannedWorkoutEditor-FormError',
    exerciseCard: '.PlannedWorkoutEditor-ExerciseCard',
    setRow: '.PlannedWorkoutEditor-SetRow'
  } as const;

  constructor(page: PlaywrightPage) {
    super(page, null);
  }

  async waitForReady(): Promise<void> {
    await this.waitForVisible();
    await this.findBySelector('form').waitFor({ state: 'visible' });
  }

  async fillPlanFields(plannedDate: string, splitTag: string): Promise<void> {
    await this.findBySelector('date').fill(plannedDate);
    await this.findBySelector('tag').fill(splitTag);
  }

  async fillDate(plannedDate: string): Promise<void> {
    await this.findBySelector('date').fill(plannedDate);
  }

  async expectDate(plannedDate: string): Promise<void> {
    await expect(this.findBySelector('date')).toHaveValue(plannedDate);
  }

  async expectDateWarning(): Promise<void> {
    await expect(this.findBySelector('dateWarning')).toHaveText('Дата в прошлом');
  }

  async expectNoDateWarning(): Promise<void> {
    await expect(this.findBySelector('form')).toBeVisible();
    await expect(this.findBySelector('dateWarning')).toHaveCount(0);
  }

  async expectPlanFields(plannedDate: string, splitTag: string): Promise<void> {
    await expect(this.findBySelector('date')).toHaveValue(plannedDate);
    await expect(this.findBySelector('tag')).toHaveValue(splitTag);
  }

  async addExercise(name: string): Promise<void> {
    await this.findBySelector('exerciseSelect').selectOption({ label: name });
    await this.findBySelector('addExercise').click();
  }

  async fillSet(exercisePosition: number, setPosition: number, reps: string, weightKg: string): Promise<void> {
    const card = this.findBySelector('exerciseCard').nth(exercisePosition);
    const inputs = card.locator('.PlannedWorkoutEditor-SetRow input[type="number"]');
    await inputs.nth(setPosition * 2).fill(reps);
    await inputs.nth(setPosition * 2 + 1).fill(weightKg);
  }

  async moveExerciseDown(exerciseName: string): Promise<void> {
    await this.page.getByRole('button', { name: `Переместить упражнение ${exerciseName} вниз`, exact: true }).click();
  }

  /** Нажимает «Сохранить», ждёт ошибку формы и проверяет, что запрос записи плана не ушёл. */
  async saveWithoutRequest(): Promise<void> {
    let sent = 0;
    const listener = (request: Request): void => {
      if (isPlanWrite(request)) {
        sent += 1;
      }
    };

    this.page.on('request', listener);
    try {
      await this.findBySelector('save').click();
      await expect(this.findBySelector('error')).toBeVisible();
    } finally {
      this.page.off('request', listener);
    }
    expect(sent).toBe(0);
  }

  async saveAndWaitForResponse(): Promise<void> {
    const responsePromise = this.page.waitForResponse(
      response =>
        response.url().includes('/api/clients/') &&
        response.url().includes('/plans') &&
        ['POST', 'PATCH'].includes(response.request().method())
    );
    await this.findBySelector('save').click();
    const response = await responsePromise;
    expect(response.ok()).toBe(true);
  }

  async expectExerciseCount(count: number): Promise<void> {
    await expect(this.findBySelector('exerciseCard')).toHaveCount(count);
  }

  async expectExerciseNames(names: readonly string[]): Promise<void> {
    const texts = await this.findBySelector('exerciseCard').locator('strong').allTextContents();
    expect(texts.map(text => text.replace(/^\d+\.\s*/, ''))).toEqual(names);
  }

  async expectError(): Promise<void> {
    await expect(this.findBySelector('error')).toBeVisible();
  }
}
