import { expect } from '@playwright/test';
import type { Locator } from 'playwright';

type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** Дробные координаты одного ряда расходятся меньше чем на пиксель. */
const TOLERANCE = 1;

async function readBox(target: Locator): Promise<Box> {
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error('Элемента нет на странице');
  }

  return box;
}

async function readBoxes(targets: Locator): Promise<Box[]> {
  const items = await targets.all();
  return await Promise.all(items.map(target => readBox(target)));
}

function middle({ y, height }: Box): number {
  return y + height / 2;
}

function center({ x, width }: Box): number {
  return x + width / 2;
}

/** Поля подхода по рядам сверху вниз. */
async function readFieldRows(row: Locator): Promise<Box[][]> {
  const rows: Box[][] = [];
  for (const box of await readBoxes(row.locator('input'))) {
    const last = rows.at(-1);
    if (last?.[0] !== undefined && Math.abs(middle(last[0]) - middle(box)) <= TOLERANCE) {
      last.push(box);
    } else {
      rows.push([box]);
    }
  }

  return rows;
}

/** Число полей в каждом ряду подхода; поля ряда идут слева направо и не накладываются. */
export async function expectFieldRows(row: Locator, counts: readonly number[]): Promise<void> {
  await expect(row).toBeVisible();
  const rows = await readFieldRows(row);
  expect(rows.map(({ length }) => length)).toEqual(counts);
  for (const fields of rows) {
    for (const [index, field] of fields.entries()) {
      const previous = fields[index - 1];
      expect(field.x).toBeGreaterThanOrEqual(previous === undefined ? 0 : previous.x + previous.width);
    }
  }
}

/** Кнопка целиком на экране и не закрыта другим элементом. */
async function expectWholeButton(button: Locator): Promise<void> {
  await expect(button).toBeInViewport({ ratio: 1 });
  const covered = await button.evaluate(element => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const hit = element.ownerDocument.elementFromPoint(left + width / 2, top + height / 2);
    return !element.contains(hit);
  });
  expect(covered, 'кнопка закрыта другим элементом').toBe(false);
}

/**
 * Кнопки подхода с этими именами стоят слева направо справа от первого ряда полей и целиком видны. Других кнопок у
 * подхода нет, кроме `underNumber`: её место проверяет `expectButtonUnderNumber`.
 */
export async function expectButtonsBesideFirstRow(
  row: Locator,
  names: readonly (string | RegExp)[],
  underNumber?: RegExp
): Promise<void> {
  await expect(row.getByRole('button')).toHaveCount(names.length + (underNumber === undefined ? 0 : 1));
  if (underNumber !== undefined) {
    await expect(row.getByRole('button', { name: underNumber })).toHaveCount(1);
  }
  await row.scrollIntoViewIfNeeded();
  const [fields = []] = await readFieldRows(row);
  let right = Math.max(...fields.map(({ x, width }) => x + width));
  const center = middle(await readBox(row.locator('input').first()));
  for (const name of names) {
    const button = row.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
    const box = await readBox(button);
    expect(box.x).toBeGreaterThanOrEqual(right);
    expect(Math.abs(middle(box) - center)).toBeLessThanOrEqual(TOLERANCE);
    await expectWholeButton(button);
    right = box.x + box.width;
  }
}

function overlap(first: Box, second: Box): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}

/**
 * Кнопка стоит в колонке номера ниже него, в ряду цели, целиком видна и не накладывается на номер, поля и цель. Между
 * номером и кнопкой может быть ряд полей, поэтому расстояние до номера не проверяется.
 */
export async function expectButtonUnderNumber(
  row: Locator,
  name: RegExp,
  number: Locator,
  target: Locator
): Promise<void> {
  const button = row.getByRole('button', { name });
  await expect(button).toBeVisible();
  await row.scrollIntoViewIfNeeded();

  const box = await readBox(button);
  const numberBox = await readBox(number);
  expect(box.y, 'кнопка не ниже номера').toBeGreaterThanOrEqual(numberBox.y + numberBox.height);
  expect(Math.abs(center(box) - center(numberBox)), 'кнопка не в колонке номера').toBeLessThanOrEqual(TOLERANCE);

  const [targetLine] = await readTextLines(target);
  if (targetLine === undefined) {
    throw new Error('У подхода нет цели');
  }
  expect(middle(targetLine), 'кнопка ниже строки цели').toBeGreaterThanOrEqual(box.y);
  expect(middle(targetLine), 'кнопка выше строки цели').toBeLessThanOrEqual(box.y + box.height);

  for (const other of [numberBox, await readBox(target), ...(await readBoxes(row.locator('input')))]) {
    expect(overlap(box, other), 'кнопка накладывается на номер, поле или цель').toBe(false);
  }
  await expectWholeButton(button);
}

/** Подписи — ровно эти тексты, каждая стоит над своим полем и не шире его. */
export async function expectLabelPlaces(labels: Locator, fields: Locator, texts: readonly string[]): Promise<void> {
  await expect(labels).toHaveText([...texts]);
  await expect(fields).toHaveCount(texts.length);
  for (let index = 0; index < texts.length; index += 1) {
    const label = labels.nth(index);
    await label.scrollIntoViewIfNeeded();
    await expect(label).toBeInViewport({ ratio: 1 });

    const labelBox = await readBox(label);
    const fieldBox = await readBox(fields.nth(index));
    expect(Math.abs(labelBox.x - fieldBox.x)).toBeLessThanOrEqual(TOLERANCE);
    expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(fieldBox.x + fieldBox.width + TOLERANCE);
    expect(labelBox.y + labelBox.height).toBeLessThanOrEqual(fieldBox.y);
  }
}

/** Среди подписей есть каждая из этих, и её текст не обрезан. */
export async function expectWholeLabels(labels: Locator, texts: readonly string[]): Promise<void> {
  const all = await labels.allTextContents();
  for (const text of texts) {
    expect(all).toContain(text);
    const overflow = await labels.nth(all.indexOf(text)).evaluate(element => ({
      x: element.scrollWidth - element.clientWidth,
      y: element.scrollHeight - element.clientHeight
    }));
    expect(overflow.x, 'подпись обрезана по ширине').toBeLessThanOrEqual(0);
    expect(overflow.y, 'подпись обрезана по высоте').toBeLessThanOrEqual(0);
  }
}

/** Подписи — ровно эти тексты, каждая целиком видна и стоит над своим полем. */
export async function expectLabelsAboveFields(
  labels: Locator,
  fields: Locator,
  texts: readonly string[]
): Promise<void> {
  await expectLabelPlaces(labels, fields, texts);
  await expectWholeLabels(labels, texts);
}

/** Подпись занимает две строки и обрезана многоточием, полное название — в её подсказке и в доступном имени поля. */
export async function expectClampedLabel(labels: Locator, fields: Locator, text: string): Promise<void> {
  const all = await labels.allTextContents();
  expect(all).toContain(text);
  const index = all.indexOf(text);
  const label = labels.nth(index);
  const size = await label.evaluate(element => {
    const style = element.ownerDocument.defaultView?.getComputedStyle(element);
    return {
      lines: element.clientHeight / Number.parseFloat(style?.lineHeight ?? ''),
      // Многоточие в конце последней видимой строки рисует только он.
      clamp: style?.webkitLineClamp,
      hidden: element.scrollHeight - element.clientHeight
    };
  });
  expect(Math.round(size.lines), 'строк в подписи').toBe(2);
  expect(size.clamp).toBe('2');
  expect(size.hidden, 'подпись не обрезана: проверять нечего').toBeGreaterThan(0);
  await expect(label).toHaveAttribute('title', text);
  expect(await fields.nth(index).getAttribute('aria-label')).toContain(text);
}

/** Каждая строка каждой подписи стоит по центру своего поля. */
export async function expectLabelsCentered(labels: Locator, fields: Locator): Promise<void> {
  await expect(labels).not.toHaveCount(0);
  await expect(fields).toHaveCount(await labels.count());
  const items = await labels.all();
  for (const [index, label] of items.entries()) {
    const field = await readBox(fields.nth(index));
    for (const line of await readTextLines(label)) {
      expect(Math.abs(center(line) - center(field)), 'подпись не по центру поля').toBeLessThanOrEqual(TOLERANCE);
    }
  }
}

/** Между соседними полями каждого ряда столько пикселей, а ширина полей одинакова. */
export async function expectFieldGaps(row: Locator, gap: number): Promise<void> {
  await expect(row).toBeVisible();
  const rows = await readFieldRows(row);
  const pairs = rows.flatMap(fields => fields.slice(1).map((field, index) => [fields[index] ?? field, field] as const));
  expect(pairs.length, 'соседних полей нет: проверять нечего').toBeGreaterThan(0);
  for (const [left, right] of pairs) {
    expect(Math.abs(right.x - left.x - left.width - gap), 'отступ между полями').toBeLessThanOrEqual(TOLERANCE);
    expect(Math.abs(right.width - left.width), 'разная ширина полей').toBeLessThanOrEqual(TOLERANCE);
  }
}

/** Значения всех полей выровнены по центру. Место числа не измеряется: его сдвигают стрелки, которые рисует браузер. */
export async function expectValuesCentered(fields: Locator): Promise<void> {
  await expect(fields).not.toHaveCount(0);
  for (const field of await fields.all()) {
    await expect(field).toHaveCSS('text-align', 'center');
  }
}

/** Поле не ошибочно ни на вид, ни для программы чтения с экрана: ей браузер отдаёт и свою проверку значения. */
export async function expectFieldValid(field: Locator): Promise<void> {
  await expect(field).toBeVisible();
  await expect(field).not.toHaveAttribute('aria-invalid');
  expect(await field.evaluate(element => (element as HTMLInputElement).validity.valid)).toBe(true);
}

/** Ни сам элемент, ни то, внутри чего он лежит, не прокручивается по горизонтали. */
export async function expectNoHorizontalScrollAround(target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  const scrollable = await target.evaluate(element => {
    const wide: string[] = [];
    for (let current: Element | null = element; current !== null; current = current.parentElement) {
      if (current.scrollWidth > current.clientWidth) {
        wide.push(`${current.tagName} ${current.className}: ${current.scrollWidth} > ${current.clientWidth}`);
      }
    }
    return wide;
  });
  expect(scrollable).toEqual([]);
}

/**
 * Вокруг текста прокручиваются страница и элементы с `overflow`. Остальные не проверяются: нижняя панель вкладки
 * тренировки заходит в поля формы, и форма «шире» экрана без всякой прокрутки.
 */
async function readScrolledAncestors(text: Locator): Promise<string[]> {
  return await text.evaluate(element => {
    const { documentElement, defaultView } = element.ownerDocument;
    const wide: string[] = [];
    for (let current: Element | null = element; current !== null; current = current.parentElement) {
      const canScroll = current === documentElement || defaultView?.getComputedStyle(current).overflowX !== 'visible';
      if (canScroll && current.scrollWidth > current.clientWidth) {
        wide.push(`${current.tagName} ${current.className}: ${current.scrollWidth} > ${current.clientWidth}`);
      }
    }
    return wide;
  });
}

/** Тексты видны целиком: каждый помещается в экран и свой элемент, горизонтальной прокрутки вокруг нет. */
export async function expectWholeTexts(texts: Locator, count: number): Promise<void> {
  await expect(texts).toHaveCount(count);
  for (const text of await texts.all()) {
    await text.scrollIntoViewIfNeeded();
    // Не 1: после прокрутки край текста встаёт на долю пикселя мимо границы.
    await expect(text).toBeInViewport({ ratio: 0.99 });
    const overflow = await text.evaluate(element => ({
      x: element.scrollWidth - element.clientWidth,
      y: element.scrollHeight - element.clientHeight
    }));
    expect(overflow.x, 'текст обрезан по ширине').toBeLessThanOrEqual(0);
    expect(overflow.y, 'текст обрезан по высоте').toBeLessThanOrEqual(0);
    expect(await readScrolledAncestors(text), 'горизонтальная прокрутка').toEqual([]);
  }
}

/** Прямоугольники строк текста сверху вниз. */
async function readTextLines(text: Locator): Promise<Box[]> {
  return await text.evaluate(element => {
    const range = element.ownerDocument.createRange();
    range.selectNodeContents(element);
    return [...range.getClientRects()].map(({ x, y, width, height }) => ({ x, y, width, height }));
  });
}

/** Номер стоит на уровне первой строки перенесённого текста, все строки текста — правее номера. */
export async function expectNumberBesideFirstLine(number: Locator, text: Locator): Promise<void> {
  const [first, ...rest] = await readTextLines(text);
  if (first === undefined) {
    throw new Error('У подхода нет текста');
  }
  expect(rest.length, 'текст не перенесён: проверять нечего').toBeGreaterThan(0);

  const box = await readBox(number);
  expect(middle(box)).toBeGreaterThanOrEqual(first.y);
  expect(middle(box)).toBeLessThanOrEqual(first.y + first.height);
  for (const line of [first, ...rest]) {
    expect(line.x).toBeGreaterThanOrEqual(box.x + box.width);
  }
}
