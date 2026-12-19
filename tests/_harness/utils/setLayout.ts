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

/** Кнопки подхода с этими именами — все его кнопки, стоят справа от первого ряда полей и целиком видны. */
export async function expectButtonsBesideFirstRow(row: Locator, names: readonly (string | RegExp)[]): Promise<void> {
  await expect(row.getByRole('button')).toHaveCount(names.length);
  await row.scrollIntoViewIfNeeded();
  const [fields = []] = await readFieldRows(row);
  const right = Math.max(...fields.map(({ x, width }) => x + width));
  const center = middle(await readBox(row.locator('input').first()));
  for (const name of names) {
    const button = row.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name });
    const box = await readBox(button);
    expect(box.x).toBeGreaterThanOrEqual(right);
    expect(Math.abs(middle(box) - center)).toBeLessThanOrEqual(TOLERANCE);
    await expect(button).toBeInViewport({ ratio: 1 });
    const covered = await button.evaluate(element => {
      const { left, top, width, height } = element.getBoundingClientRect();
      const hit = element.ownerDocument.elementFromPoint(left + width / 2, top + height / 2);
      return !element.contains(hit);
    });
    expect(covered, 'кнопка закрыта другим элементом').toBe(false);
  }
}

/** Подписи — ровно эти тексты, каждая целиком видна и стоит над своим полем. */
export async function expectLabelsAboveFields(
  labels: Locator,
  fields: Locator,
  texts: readonly string[]
): Promise<void> {
  await expect(labels).toHaveText([...texts]);
  await expect(fields).toHaveCount(texts.length);
  for (let index = 0; index < texts.length; index += 1) {
    const label = labels.nth(index);
    await label.scrollIntoViewIfNeeded();
    await expect(label).toBeInViewport({ ratio: 1 });
    const overflow = await label.evaluate(element => ({
      x: element.scrollWidth - element.clientWidth,
      y: element.scrollHeight - element.clientHeight
    }));
    expect(overflow.x, 'подпись обрезана по ширине').toBeLessThanOrEqual(0);
    expect(overflow.y, 'подпись обрезана по высоте').toBeLessThanOrEqual(0);

    const labelBox = await readBox(label);
    const fieldBox = await readBox(fields.nth(index));
    expect(Math.abs(labelBox.x - fieldBox.x)).toBeLessThanOrEqual(TOLERANCE);
    expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(fieldBox.x + fieldBox.width + TOLERANCE);
    expect(labelBox.y + labelBox.height).toBeLessThanOrEqual(fieldBox.y);
  }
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
