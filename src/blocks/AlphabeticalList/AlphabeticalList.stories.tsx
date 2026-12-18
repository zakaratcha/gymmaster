import { type FC, type ReactNode, useCallback } from 'react';
import { observer, useLocalObservable } from 'mobx-react-lite';
import type { Meta, StoryObj } from '@storybook/react-vite';

import type { NamedItem } from '../../services/util/collation.models';
import { sortByName } from '../../services/util/collation.utils';
import { Button } from '../Button/Button';
import { AlphabeticalList } from './AlphabeticalList';

type StoryAction = {
  readonly items: readonly NamedItem[];
  readonly revealId: string;
};

type AlphabeticalListStoryProps = {
  readonly initialItems: readonly NamedItem[];
  readonly actionLabel?: string;
  /** Что делает кнопка истории: новый список и строка, которую показать. */
  act?(items: readonly NamedItem[]): StoryAction;
};

type AlphabeticalListStoryState = {
  items: readonly NamedItem[];
  revealId?: string;
  apply(action: StoryAction): void;
  clearRevealId(): void;
};

function renderStoryItem(item: NamedItem): ReactNode {
  return <div style={{ padding: '0.875rem 1rem' }}>{item.name}</div>;
}

const AlphabeticalListStory: FC<AlphabeticalListStoryProps> = observer(({ initialItems, actionLabel, act }) => {
  const state = useLocalObservable<AlphabeticalListStoryState>(() => ({
    items: initialItems,
    apply(action) {
      this.items = action.items;
      this.revealId = action.revealId;
    },
    clearRevealId() {
      this.revealId = undefined;
    }
  }));

  const handleAction = useCallback(() => {
    if (act !== undefined) {
      state.apply(act(state.items));
    }
  }, [act, state]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: '24rem' }}>
      {actionLabel !== undefined && (
        <Button onClick={handleAction} type='button'>
          {actionLabel}
        </Button>
      )}
      <AlphabeticalList
        items={state.items}
        onRevealHandled={state.clearRevealId}
        renderItem={renderStoryItem}
        revealId={state.revealId}
      />
    </div>
  );
});

const baseItems: readonly NamedItem[] = [
  { id: 'bench', name: 'Жим лёжа' },
  { id: 'overhead', name: 'Армейский жим' },
  { id: 'row', name: 'Тяга штанги в наклоне' },
  { id: 'squat', name: 'приседание со штангой' },
  { id: 'pullup', name: 'Подтягивания' },
  { id: 'lunge', name: 'Выпады' }
];

const longItems: readonly NamedItem[] = Array.from({ length: 40 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');
  return { id: `exercise-${number}`, name: `Упражнение ${number}` };
});

function insertInMiddle(items: readonly NamedItem[]): StoryAction {
  const id = `added-${String(items.length)}`;
  return { items: [...items, { id, name: 'Ёлочка' }], revealId: id };
}

function renameFirstToLast(items: readonly NamedItem[]): StoryAction {
  const [first] = sortByName(items);
  if (first === undefined) {
    return { items, revealId: '' };
  }

  return {
    items: items.map(item => (item.id === first.id ? { ...item, name: `Яблочко (${first.name})` } : item)),
    revealId: first.id
  };
}

function appendToEnd(items: readonly NamedItem[]): StoryAction {
  const id = `added-${String(items.length)}`;
  return { items: [...items, { id, name: `Ягодичный мост ${String(items.length)}` }], revealId: id };
}

const meta = {
  title: 'Blocks/AlphabeticalList',
  component: AlphabeticalListStory,
  args: {
    initialItems: baseItems
  }
} satisfies Meta<typeof AlphabeticalListStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const InsertInMiddle: Story = {
  args: {
    actionLabel: 'Добавить «Ёлочка»',
    act: insertInMiddle
  }
};

export const RenameMoves: Story = {
  args: {
    actionLabel: 'Переименовать первую строку',
    act: renameFirstToLast
  }
};

export const LongList: Story = {
  args: {
    initialItems: longItems,
    actionLabel: 'Добавить строку в конец',
    act: appendToEnd
  }
};
