import { expect } from '@playwright/test';
import type { Locator, Page } from 'playwright';

const CUSTOM_MEASURES_URL = '**/api/exercises/custom-measures';
const CUSTOM_MEASURE_URL = '**/api/exercises/custom-measures/*';
const CUSTOM_MEASURES_PATH = /\/api\/exercises\/custom-measures$/;

/**
 * Открывает форму упражнения и ждёт ответа на запрос своих мер: до него проверка «предложены ровно готовые меры»
 * прошла бы впустую, а мера из другой вкладки попала бы в форму ещё при открытии.
 */
export async function openFormAndWaitForMeasures(page: Page, openForm: () => Promise<void>): Promise<void> {
  const [response] = await Promise.all([
    page.waitForResponse(
      item => CUSTOM_MEASURES_PATH.test(new URL(item.url()).pathname) && item.request().method() === 'GET'
    ),
    openForm()
  ]);
  await response.finished();
}

/** Запрос списка своих мер отвечает 500 до конца сценария. */
export async function failCustomMeasuresRequest(page: Page): Promise<void> {
  await page.route(CUSTOM_MEASURES_URL, async route => {
    await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"internal"}' });
  });
}

/** Запрос удаления своей меры остаётся без ответа до конца сценария. */
export async function delayMeasureDeletion(page: Page): Promise<void> {
  await page.route(CUSTOM_MEASURE_URL, async route => {
    if (route.request().method() !== 'DELETE') {
      await route.fallback();
    }
  });
}

export async function failMeasureDeletion(page: Page): Promise<void> {
  await page.route(CUSTOM_MEASURE_URL, async route => {
    if (route.request().method() !== 'DELETE') {
      await route.fallback();
      return;
    }

    await route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"internal"}' });
  });
}

/**
 * Поле «Меры подхода» внутри формы `form`. «Отмена», «Удалить» и «Добавить» в форме бывают не одни, поэтому всё
 * ищется внутри поля.
 */
export class MeasureField {
  private readonly field: Locator;

  constructor(form: Locator) {
    this.field = form.getByRole('group', { name: 'Меры подхода', exact: true });
  }

  async openSettings(): Promise<void> {
    await this.button('Изменить').click();
    await this.expectSettingsOpen();
  }

  async closeSettings(): Promise<void> {
    await this.button('Готово').click();
    await this.expectSettingsClosed();
  }

  async expectSettingsOpen(): Promise<void> {
    await expect(this.button('Готово')).toHaveAttribute('aria-expanded', 'true');
    await expect(this.selectedList).toBeVisible();
  }

  async expectSettingsClosed(): Promise<void> {
    await expect(this.button('Изменить')).toHaveAttribute('aria-expanded', 'false');
    await expect(this.selectedList).toHaveCount(0);
  }

  /** Строка мер целиком. */
  async expectSummary(text: string): Promise<void> {
    await expect(this.field.locator('.MeasureField-Summary > span')).toHaveText(text);
  }

  /** Нажимает предложенную меру с точно такой подписью. */
  async add(label: string): Promise<void> {
    await this.offeredMeasure(label).click();
  }

  async moveUp(name: string): Promise<void> {
    await this.button(`Выше: ${name}`).click();
  }

  async remove(name: string): Promise<void> {
    await this.button(`Убрать: ${name}`).click();
  }

  /** Выбраны ровно эти меры в этом порядке, вместе с видом. */
  async expectSelected(labels: readonly string[]): Promise<void> {
    await expect(this.selectedList.locator('.MeasureField-Item > span')).toHaveText([...labels]);
  }

  /** Предложены ровно эти меры в этом порядке, вместе с видом. */
  async expectOffered(labels: readonly string[]): Promise<void> {
    await expect(this.offeredList.getByRole('listitem')).toHaveText([...labels]);
  }

  async expectRemoveDisabled(name: string): Promise<void> {
    await expect(this.button(`Убрать: ${name}`)).toBeDisabled();
  }

  async expectMoveUpDisabled(name: string): Promise<void> {
    await expect(this.button(`Выше: ${name}`)).toBeDisabled();
  }

  async expectOfferedDisabled(label: string): Promise<void> {
    await expect(this.offeredMeasure(label)).toBeDisabled();
  }

  async toggleEntry(): Promise<void> {
    await this.button('Своя мера').click();
  }

  async expectEntryToggleDisabled(): Promise<void> {
    await expect(this.button('Своя мера')).toBeDisabled();
  }

  async expectEntryClosed(): Promise<void> {
    await this.expectSettingsOpen();
    await expect(this.nameInput).toHaveCount(0);
  }

  async fillEntryName(name: string): Promise<void> {
    await this.nameInput.fill(name);
  }

  async fillEntryUnit(unit: string): Promise<void> {
    await this.unitInput.fill(unit);
  }

  async selectEntryKind(kind: string): Promise<void> {
    await this.kindRadio(kind).check();
  }

  async expectEntryKind(kind: string): Promise<void> {
    await expect(this.kindRadio(kind)).toBeChecked();
  }

  async expectEntryName(name: string): Promise<void> {
    await expect(this.nameInput).toHaveValue(name);
  }

  async expectEntryNameFocused(): Promise<void> {
    await expect(this.nameInput).toBeFocused();
    await expect(this.nameInput).toBeInViewport({ ratio: 1 });
  }

  async expectNoEntryUnit(): Promise<void> {
    await expect(this.nameInput).toBeVisible();
    await expect(this.unitInput).toHaveCount(0);
  }

  async clickAddEntry(): Promise<void> {
    await this.button('Добавить').click();
  }

  async pressEnterInEntryName(): Promise<void> {
    await this.nameInput.press('Enter');
  }

  async pressEnterInEntryKind(kind: string): Promise<void> {
    await this.kindRadio(kind).press('Enter');
  }

  /** Открывает поля своей меры и добавляет меру кнопкой «Добавить»; настройка уже раскрыта. */
  async addCustomMeasure(name: string, options: { unit?: string; kind?: string } = {}): Promise<void> {
    await this.toggleEntry();
    await this.fillEntryName(name);
    if (options.unit !== undefined) {
      await this.fillEntryUnit(options.unit);
    }
    if (options.kind !== undefined) {
      await this.selectEntryKind(options.kind);
    }
    await this.clickAddEntry();
    await this.expectEntryClosed();
  }

  async askDeletion(name: string): Promise<void> {
    await this.button(`Удалить: ${name}`).click();
    await expect(this.field.getByText(`Удалить меру «${name}» насовсем?`, { exact: true })).toBeVisible();
  }

  async confirmDeletion(): Promise<void> {
    await this.button('Удалить').click();
  }

  async cancelDeletion(): Promise<void> {
    await this.button('Отмена').click();
  }

  async expectMessage(text: string): Promise<void> {
    await expect(this.field.getByText(text, { exact: true })).toBeVisible();
  }

  async expectNoMessage(text: string): Promise<void> {
    await expect(this.field).toBeVisible();
    await expect(this.field.getByText(text, { exact: true })).toHaveCount(0);
  }

  private get selectedList(): Locator {
    return this.field.getByRole('list', { name: 'Выбранные меры', exact: true });
  }

  private get offeredList(): Locator {
    return this.field.getByRole('list', { name: 'Другие меры', exact: true });
  }

  private get nameInput(): Locator {
    return this.field.getByRole('textbox', { name: 'Название меры', exact: true });
  }

  private get unitInput(): Locator {
    return this.field.getByRole('textbox', { name: 'Единица', exact: true });
  }

  private kindRadio(kind: string): Locator {
    return this.field.getByRole('radio', { name: kind, exact: true });
  }

  private offeredMeasure(label: string): Locator {
    return this.offeredList.getByRole('button', { name: label, exact: true });
  }

  private button(name: string): Locator {
    return this.field.getByRole('button', { name, exact: true });
  }
}
