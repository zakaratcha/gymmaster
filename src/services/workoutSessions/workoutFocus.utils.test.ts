import { describe, expect, it } from 'vitest';

import { positionAfterMove, positionAfterRemove, resolveFocusPosition } from './workoutFocus.utils';

function exercises(...ids: string[]): { readonly exerciseId: string }[] {
  return ids.map(exerciseId => ({ exerciseId }));
}

describe('resolveFocusPosition', () => {
  it('без запомненного фокуса выбирает первое упражнение', () => {
    expect(resolveFocusPosition(exercises('присед', 'жим'), null)).toBe(0);
  });

  it('у пустой тренировки возвращает -1', () => {
    expect(resolveFocusPosition([], null)).toBe(-1);
    expect(resolveFocusPosition([], { position: 0, exerciseId: 'присед' })).toBe(-1);
  });

  it('оставляет позицию, если на ней то же упражнение', () => {
    expect(resolveFocusPosition(exercises('присед', 'жим', 'тяга'), { position: 1, exerciseId: 'жим' })).toBe(1);
  });

  it('находит упражнение на другой позиции', () => {
    expect(resolveFocusPosition(exercises('присед', 'жим', 'тяга'), { position: 1, exerciseId: 'тяга' })).toBe(2);
  });

  it('при повторе упражнения берёт ближайшее к запомненной позиции вхождение', () => {
    expect(
      resolveFocusPosition(exercises('жим', 'присед', 'тяга', 'присед', 'жим', 'жим'), {
        position: 3,
        exerciseId: 'жим'
      })
    ).toBe(4);
  });

  it('при равном расстоянии берёт меньший индекс', () => {
    expect(
      resolveFocusPosition(exercises('жим', 'присед', 'тяга', 'присед', 'жим'), { position: 2, exerciseId: 'жим' })
    ).toBe(0);
    expect(resolveFocusPosition(exercises('жим', 'присед', 'жим'), { position: 1, exerciseId: 'жим' })).toBe(0);
  });

  it('при повторе упражнения с совпадающей позицией берёт именно её', () => {
    expect(resolveFocusPosition(exercises('жим', 'присед', 'жим'), { position: 2, exerciseId: 'жим' })).toBe(2);
  });

  it('без упражнения в списке выбирает первое', () => {
    expect(resolveFocusPosition(exercises('присед', 'жим'), { position: 1, exerciseId: 'тяга' })).toBe(0);
  });

  it('при позиции за концом списка без упражнения выбирает первое', () => {
    expect(resolveFocusPosition(exercises('присед', 'жим'), { position: 5, exerciseId: 'тяга' })).toBe(0);
  });

  it('при позиции за концом списка находит упражнение', () => {
    expect(resolveFocusPosition(exercises('присед', 'жим'), { position: 5, exerciseId: 'присед' })).toBe(0);
  });
});

describe('positionAfterRemove', () => {
  it('сдвигает позицию при удалении перед текущим', () => {
    expect(positionAfterRemove(2, 0, 2)).toBe(1);
  });

  it('оставляет позицию при удалении после текущего', () => {
    expect(positionAfterRemove(1, 2, 2)).toBe(1);
  });

  it('при удалении текущего переходит на следующее', () => {
    expect(positionAfterRemove(1, 1, 2)).toBe(1);
  });

  it('при удалении текущего последнего переходит на предыдущее', () => {
    expect(positionAfterRemove(2, 2, 2)).toBe(1);
  });

  it('при удалении единственного возвращает -1', () => {
    expect(positionAfterRemove(0, 0, 0)).toBe(-1);
  });
});

describe('positionAfterMove', () => {
  it('переносит текущее вверх', () => {
    expect(positionAfterMove(2, 2, 1)).toBe(1);
  });

  it('переносит текущее вниз', () => {
    expect(positionAfterMove(0, 0, 1)).toBe(1);
  });

  it('сдвигает текущее вниз, когда соседа сверху переносят через него', () => {
    expect(positionAfterMove(1, 0, 1)).toBe(0);
  });

  it('сдвигает текущее вверх, когда соседа снизу переносят через него', () => {
    expect(positionAfterMove(1, 2, 1)).toBe(2);
  });

  it('не меняет позицию, если перенос не задевает текущее', () => {
    expect(positionAfterMove(0, 1, 2)).toBe(0);
    expect(positionAfterMove(2, 0, 1)).toBe(2);
  });
});
