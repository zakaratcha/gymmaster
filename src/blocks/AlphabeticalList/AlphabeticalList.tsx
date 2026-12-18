import { type ReactNode, useEffect, useRef } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';

import { prefersReducedMotion } from '../../services/common/prefersReducedMotion';
import type { NamedItem } from '../../services/util/collation.models';
import { sortByName } from '../../services/util/collation.utils';

import './AlphabeticalList.scss';

const cnAlphabeticalList = cn('AlphabeticalList');

/** Сколько держится подсветка показанной строки. */
const HIGHLIGHT_MS = 2000;

export type AlphabeticalListProps<T extends NamedItem> = {
  readonly items: readonly T[];
  /** Содержимое строки; разметку строки задаёт вызывающий. */
  renderItem(item: T): ReactNode;
  /** Одноразовый запрос показать строку: прокрутить к ней и подсветить. */
  readonly revealId?: string;
  /** Запрос показа обработан, в том числе когда строки нет в списке: вызывающий сбрасывает `revealId`. */
  onRevealHandled?(): void;
};

type AlphabeticalListState = {
  highlightedId?: string;
  setHighlightedId(value: string | undefined): void;
};

function findItemElement(list: HTMLUListElement | null, id: string): HTMLElement | undefined {
  if (list === null) {
    return undefined;
  }

  for (const child of list.children) {
    if (child instanceof HTMLElement && child.dataset.itemId === id) {
      return child;
    }
  }

  return undefined;
}

function AlphabeticalListView<T extends NamedItem>({
  items,
  renderItem,
  revealId,
  onRevealHandled
}: Readonly<AlphabeticalListProps<T>>): ReactNode {
  const state = useLocalObservable<AlphabeticalListState>(() => ({
    setHighlightedId(value) {
      this.highlightedId = value;
    }
  }));
  const listRef = useRef<HTMLUListElement>(null);
  const highlightTimerRef = useRef<number | undefined>(undefined);

  // Пассивный эффект, а не layout: закрытие диалога возвращает фокус строке раньше прокрутки,
  // иначе мгновенная прокрутка к фокусу оборвёт плавную. Прокрутка синхронная: при остановленных
  // часах в e2e таймеры и кадры анимации не идут. Повторный прогон под StrictMode заводит таймер заново.
  useEffect(() => {
    if (revealId === undefined) {
      return;
    }

    const element = findItemElement(listRef.current, revealId);
    if (element !== undefined) {
      element.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      window.clearTimeout(highlightTimerRef.current);
      state.setHighlightedId(revealId);
      highlightTimerRef.current = window.setTimeout(() => {
        state.setHighlightedId(undefined);
      }, HIGHLIGHT_MS);
    }

    onRevealHandled?.();
  }, [revealId, onRevealHandled, state]);

  // Строка исчезла из списка: без сброса она вернулась бы подсвеченной, если таймер ещё не сработал.
  useEffect(() => {
    if (state.highlightedId !== undefined && !items.some(item => item.id === state.highlightedId)) {
      window.clearTimeout(highlightTimerRef.current);
      state.setHighlightedId(undefined);
    }
  }, [items, state]);

  useEffect(
    () => () => {
      window.clearTimeout(highlightTimerRef.current);
    },
    []
  );

  return (
    <ul ref={listRef} className={cnAlphabeticalList()}>
      {sortByName(items).map(item => (
        <li
          key={item.id}
          className={cnAlphabeticalList('Item', { highlighted: item.id === state.highlightedId })}
          data-item-id={item.id}
        >
          {renderItem(item)}
        </li>
      ))}
    </ul>
  );
}

/** Список, который держит строки по алфавиту и по запросу показывает строку: прокручивает к ней и подсвечивает. */
export const AlphabeticalList = observer(AlphabeticalListView) as <T extends NamedItem>(
  props: AlphabeticalListProps<T>
) => ReactNode;
