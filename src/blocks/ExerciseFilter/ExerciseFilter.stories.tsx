import { observer, useLocalObservable } from 'mobx-react-lite';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { FC } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import {
  type ExerciseFilter as ExerciseFilterValue,
  noExerciseFilter
} from '../../services/exercises/exerciseFilter.models';
import { ExerciseFilter, type ExerciseFilterProps } from './ExerciseFilter';

type ExerciseFilterStoryState = {
  value: ExerciseFilterValue;
  setValue(value: ExerciseFilterValue): void;
};

const ExerciseFilterStory: FC<ExerciseFilterProps> = observer(props => {
  const state = useLocalObservable<ExerciseFilterStoryState>(() => ({
    value: props.value,
    setValue(value) {
      this.value = value;
    }
  }));

  return <ExerciseFilter {...props} value={state.value} onChange={state.setValue} />;
});

async function openFields(canvasElement: HTMLElement): Promise<void> {
  const canvas = within(canvasElement);
  const toggle = canvas.getByRole('button', { name: /^Фильтр/ });
  await expect(canvas.queryByRole('group')).not.toBeInTheDocument();
  await userEvent.click(toggle);
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(canvas.getByRole('group', { name: 'Группы мышц' })).toBeVisible();
  await expect(canvas.getByRole('group', { name: 'Оборудование' })).toBeVisible();
}

const meta = {
  title: 'Blocks/ExerciseFilter',
  component: ExerciseFilter,
  args: {
    customTags: ['дом', 'Ёлка', 'Резинка'],
    onChange: () => null,
    value: noExerciseFilter
  },
  render: args => <ExerciseFilterStory {...args} />
} satisfies Meta<typeof ExerciseFilter>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  play: async ({ canvasElement }) => {
    await openFields(canvasElement);
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('group', { name: 'Свои теги' })).toBeVisible();
    await expect(canvas.queryByRole('button', { name: 'Сбросить' })).not.toBeInTheDocument();
  }
};

export const Selected: Story = {
  args: {
    value: {
      query: 'жим',
      muscleGroups: ['chest', 'arms'],
      equipment: ['machine', 'none'],
      customTags: ['Резинка']
    }
  },
  play: async ({ canvasElement }) => {
    await openFields(canvasElement);
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Фильтр · 5' })).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Сбросить' })).toBeVisible();
    await expect(canvas.getAllByRole('checkbox', { checked: true })).toHaveLength(5);
  }
};

export const WithoutCustomTags: Story = {
  args: {
    customTags: []
  },
  play: async ({ canvasElement }) => {
    await openFields(canvasElement);
    await expect(within(canvasElement).queryByRole('group', { name: 'Свои теги' })).not.toBeInTheDocument();
  }
};
