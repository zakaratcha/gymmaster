import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { defaultMeasures, type Measure, readyMeasures } from '../../services/exercises/exerciseMeasures.models';
import type { Exercise } from '../../services/exercises/exercises.models';
import { noExerciseTags } from '../../services/exercises/exerciseTags.models';
import { ExerciseFormStore } from '../../stores/exerciseForm.store';
import { MeasureField } from './MeasureField';

const amplitude: Measure = { id: 'amplitude', name: 'Амплитуда', unit: 'см', kind: 'decimal' };
const hold: Measure = { id: 'hold', name: 'Удержание', kind: 'time' };
const leftReps: Measure = { id: 'left-reps', name: 'Повторы левой', kind: 'integer' };

function createForm(measures: readonly Measure[], prepare?: (form: ExerciseFormStore) => void): ExerciseFormStore {
  const exercise: Exercise = { id: '1', name: 'Махи', used: false, measures, ...noExerciseTags };
  const form = new ExerciseFormStore();
  form.reset(exercise);
  prepare?.(form);
  return form;
}

const meta = {
  title: 'Blocks/MeasureField',
  component: MeasureField,
  args: {
    disabled: false,
    form: createForm(defaultMeasures),
    onDeleteMeasure: () => null
  }
} satisfies Meta<typeof MeasureField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const field = within(within(canvasElement).getByRole('group', { name: 'Меры подхода' }));
    await expect(field.getByText('Вес, кг · Повторы')).toBeVisible();
    await expect(field.getByRole('button', { name: 'Изменить' })).toHaveAttribute('aria-expanded', 'false');
  }
};

export const Settings: Story = {
  args: {
    form: createForm(defaultMeasures, form => {
      form.toggleMeasureSettings();
    })
  }
};

export const CustomMeasureEntry: Story = {
  args: {
    form: createForm(defaultMeasures, form => {
      form.toggleMeasureSettings();
      form.toggleMeasureEntry();
      form.setMeasureEntryName('Амплитуда');
      form.setMeasureEntryUnit('см');
      form.setMeasureEntryKind('decimal');
    })
  }
};

export const RejectedEntry: Story = {
  args: {
    form: createForm(defaultMeasures, form => {
      form.toggleMeasureEntry();
      form.setMeasureEntryName('вес');
      form.commitMeasureEntry();
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('alert')).toHaveTextContent('Мера «Вес» уже есть');
    await expect(canvas.getByRole('textbox', { name: 'Название меры' })).toHaveFocus();
  }
};

export const FourMeasures: Story = {
  args: {
    form: createForm(readyMeasures.slice(0, 4), form => {
      form.toggleMeasureSettings();
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Не больше 4 мер')).toBeVisible();
    await expect(canvas.getByRole('button', { name: 'Своя мера' })).toBeDisabled();
  }
};

export const CustomMeasures: Story = {
  args: {
    form: createForm([leftReps], form => {
      form.offerCustomMeasures([amplitude, leftReps, hold]);
      form.toggleMeasureSettings();
    })
  }
};

export const DeleteConfirmation: Story = {
  args: {
    form: createForm([leftReps], form => {
      form.offerCustomMeasures([amplitude, leftReps, hold]);
      form.toggleMeasureSettings();
      form.askMeasureDeletion(amplitude);
    })
  }
};

export const DeleteRejected: Story = {
  args: {
    form: createForm([leftReps], form => {
      form.offerCustomMeasures([amplitude, leftReps, hold]);
      form.toggleMeasureSettings();
      form.failMeasureDeletion(
        amplitude,
        'Мера «Амплитуда» стоит в упражнениях: «Выпады в сторону» (в архиве), «Махи». Сначала уберите её из них и сохраните упражнения, архивные для этого верните из архива'
      );
    })
  }
};

export const Disabled: Story = {
  args: {
    disabled: true,
    form: createForm([...defaultMeasures, leftReps], form => {
      form.offerCustomMeasures([amplitude, leftReps]);
      form.toggleMeasureSettings();
      form.toggleMeasureEntry();
      form.setMeasureEntryName('Наклон');
    })
  }
};
