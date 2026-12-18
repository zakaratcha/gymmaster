import { expect } from '@playwright/test';
import type { Locator } from 'playwright';

/**
 * Элемент целиком на экране и ничем не закрыт. `toBeInViewport` перекрытия не видит, поэтому элемент ещё должен быть
 * верхним у своих углов и в центре. Отступ точек от боковых краёв больше скругления.
 */
export async function expectFullyVisible(target: Locator): Promise<void> {
  await expect(target).toBeInViewport({ ratio: 1 });
  const covered = await target.evaluate(element => {
    const inset = 14;
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const points = [
      [left + inset, top + 2],
      [right - inset, top + 2],
      [(left + right) / 2, (top + bottom) / 2],
      [left + inset, bottom - 2],
      [right - inset, bottom - 2]
    ] as const;
    return points
      .map(([x, y]) => ({ x, y, hit: element.ownerDocument.elementFromPoint(x, y) }))
      .filter(({ hit }) => hit !== element)
      .map(({ x, y, hit }) => `${String(x)};${String(y)} — ${hit?.className ?? 'вне экрана'}`);
  });
  expect(covered, 'точки элемента, закрытые другими').toEqual([]);
}
