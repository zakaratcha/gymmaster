import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import type { Measure } from '../../services/exercises/exerciseMeasures.models';
import { SetValueField } from './SetValueField';

const reps: Measure = { id: 'reps', name: 'Повторы', kind: 'integer' };
const weight: Measure = { id: 'weight', name: 'Вес', unit: 'кг', kind: 'decimal' };
const time: Measure = { id: 'time', name: 'Время', kind: 'time' };
const amplitude: Measure = {
  id: 'amplitude',
  name: 'Амплитуда сгибания в локтевом суставе',
  unit: 'см',
  kind: 'decimal'
};

const meta = {
  title: 'Blocks/SetValueField',
  component: SetValueField,
  args: {
    measure: reps,
    setPosition: 0,
    value: '8',
    onBlur: fn(),
    onChange: fn()
  }
} satisfies Meta<typeof SetValueField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Integer: Story = {};

export const Decimal: Story = {
  args: { measure: weight, value: '80.5' }
};

export const Time: Story = {
  args: { measure: time, value: '90' },
  play: async ({ args, canvasElement }) => {
    const field = within(canvasElement).getByRole('textbox', { name: 'Время, мм:сс, подход 1' });
    await expect(field).toHaveAttribute('inputmode', 'numeric');
    await userEvent.click(field);
    await userEvent.tab();
    await expect(args.onChange).toHaveBeenCalledWith('1:30');
    await expect(args.onBlur).toHaveBeenCalledOnce();
  }
};

export const Invalid: Story = {
  args: { invalid: true, measure: time, value: '1:75' }
};

export const Labelled: Story = {
  args: { labelled: true, measure: amplitude, value: '45.5' }
};
