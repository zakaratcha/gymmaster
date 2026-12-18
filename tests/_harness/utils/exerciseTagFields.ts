import { expect } from '@playwright/test';
import type { Locator } from 'playwright';

/** Подпись поля тегов в форме упражнения и в фильтре. */
export type ExerciseTagField = 'Группы мышц' | 'Оборудование' | 'Свои теги';

/** Поле тегов внутри `root`: у формы и фильтра подписи полей одинаковые. */
export function findTagField(root: Locator, field: ExerciseTagField): Locator {
  return root.getByRole('group', { name: field, exact: true });
}

function findTagChip(root: Locator, field: ExerciseTagField, name: string): Locator {
  return findTagField(root, field).getByRole('checkbox', { name, exact: true });
}

export async function selectTags(root: Locator, field: ExerciseTagField, names: readonly string[]): Promise<void> {
  for (const name of names) {
    const chip = findTagChip(root, field, name);
    await expect(chip).not.toBeChecked();
    await chip.click();
  }
}

export async function unselectTag(root: Locator, field: ExerciseTagField, name: string): Promise<void> {
  const chip = findTagChip(root, field, name);
  await expect(chip).toBeChecked();
  await chip.click();
}

/** Выбраны ровно эти теги поля в этом порядке, остальные сняты. */
export async function expectSelectedTags(
  root: Locator,
  field: ExerciseTagField,
  names: readonly string[]
): Promise<void> {
  await expectChipNames(findTagField(root, field).getByRole('checkbox', { checked: true }), names);
}

/** Поле показывает ровно эти теги в этом порядке, выбранные и нет. */
export async function expectOfferedTags(
  root: Locator,
  field: ExerciseTagField,
  names: readonly string[]
): Promise<void> {
  await expectChipNames(findTagField(root, field).getByRole('checkbox'), names);
}

async function expectChipNames(chips: Locator, names: readonly string[]): Promise<void> {
  await expect
    .poll(
      async () =>
        await chips.evaluateAll(inputs => inputs.map(input => input.closest('label')?.textContent?.trim() ?? ''))
    )
    .toEqual([...names]);
}
