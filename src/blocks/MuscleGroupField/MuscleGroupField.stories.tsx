import { observer, useLocalObservable } from 'mobx-react-lite';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { FC } from 'react';

import type { MuscleGroup } from '../../services/exercises/exerciseTags.models';
import { MuscleGroupField, type MuscleGroupFieldProps } from './MuscleGroupField';

type MuscleGroupFieldStoryState = {
  value: readonly MuscleGroup[];
  setValue(value: readonly MuscleGroup[]): void;
};

const MuscleGroupFieldStory: FC<MuscleGroupFieldProps> = observer(props => {
  const state = useLocalObservable<MuscleGroupFieldStoryState>(() => ({
    value: props.value,
    setValue(value) {
      this.value = value;
    }
  }));

  return <MuscleGroupField {...props} value={state.value} onChange={state.setValue} />;
});

const meta = {
  title: 'Blocks/MuscleGroupField',
  component: MuscleGroupField,
  args: {
    onChange: () => null,
    value: []
  },
  render: args => <MuscleGroupFieldStory {...args} />
} satisfies Meta<typeof MuscleGroupField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Selected: Story = {
  args: {
    value: ['back', 'biceps', 'legs']
  }
};

export const Disabled: Story = {
  args: {
    disabled: true,
    value: ['back', 'biceps', 'legs']
  }
};
