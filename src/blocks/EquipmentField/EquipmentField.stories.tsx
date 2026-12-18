import { observer, useLocalObservable } from 'mobx-react-lite';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { FC } from 'react';

import type { Equipment } from '../../services/exercises/exerciseTags.models';
import { EquipmentField, type EquipmentFieldProps } from './EquipmentField';

type EquipmentFieldStoryState = {
  value: readonly Equipment[];
  setValue(value: readonly Equipment[]): void;
};

const EquipmentFieldStory: FC<EquipmentFieldProps> = observer(props => {
  const state = useLocalObservable<EquipmentFieldStoryState>(() => ({
    value: props.value,
    setValue(value) {
      this.value = value;
    }
  }));

  return <EquipmentField {...props} value={state.value} onChange={state.setValue} />;
});

const meta = {
  title: 'Blocks/EquipmentField',
  component: EquipmentField,
  args: {
    onChange: () => null,
    value: []
  },
  render: args => <EquipmentFieldStory {...args} />
} satisfies Meta<typeof EquipmentField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Selected: Story = {
  args: {
    value: ['machine', 'accessory']
  }
};

export const Disabled: Story = {
  args: {
    disabled: true,
    value: ['none']
  }
};

export const NoneCombinable: Story = {
  args: {
    noneCombinable: true,
    value: ['machine', 'none']
  }
};
