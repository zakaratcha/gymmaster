import type { Meta, StoryObj } from '@storybook/react-vite';

import { CheckboxChip } from './CheckboxChip';

const meta = {
  title: 'Blocks/CheckboxChip',
  component: CheckboxChip,
  args: {
    checked: false,
    children: 'Бицепс',
    name: 'story-chip',
    onChange: () => null,
    value: 'biceps'
  }
} satisfies Meta<typeof CheckboxChip>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Checked: Story = {
  args: {
    checked: true
  }
};

export const Disabled: Story = {
  args: {
    checked: true,
    disabled: true
  }
};
