import type { DataTable } from '@cucumber/cucumber';
import { expect } from '@playwright/test';

import type { Measure, MeasureInput } from '../../../src/services/exercises/exerciseMeasures.models';

const READY_MEASURE_IDS: Readonly<Record<string, string>> = {
  Вес: 'weight',
  Повторы: 'reps',
  Время: 'time',
  Дистанция: 'distance',
  Скорость: 'speed'
};

/** В таблице ожиданий — `id` любой своей меры. */
const CUSTOM_MEASURE_ID = 'своя';

/**
 * Меры для подготовки данных из таблицы «name | unit | kind»: готовая или уже заведённая мера — по `id`, остальные —
 * новые. У имеющейся меры единицу и вид можно не писать.
 */
export function parseMeasuresTable(table: DataTable, customMeasures: readonly Measure[]): MeasureInput[] {
  return table.hashes().map(({ name = '', unit = '', kind = '' }) => {
    const id = READY_MEASURE_IDS[name] ?? customMeasures.find(measure => measure.name === name)?.id;
    return id === undefined ? ({ name, ...(unit !== '' && { unit }), kind } as MeasureInput) : { id };
  });
}

/** Сверяет меры из ответа API с таблицей «id | name | unit | kind» целиком: порядок, названия, единицы и виды. */
export function expectMeasures(measures: readonly Measure[] | undefined, table: DataTable): void {
  expect(measures).toStrictEqual(
    table.hashes().map(({ id, name, unit = '', kind }) => ({
      id: id === CUSTOM_MEASURE_ID ? expect.any(String) : id,
      name,
      ...(unit !== '' && { unit }),
      kind
    }))
  );
  const customIds = (measures ?? []).map(measure => measure.id).filter((_id, i) => table.hashes()[i]?.id === 'своя');
  expect(customIds.filter(id => Object.values(READY_MEASURE_IDS).includes(id))).toEqual([]);
}
