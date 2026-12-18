import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { defaultMeasures } from '../../services/exercises/exerciseMeasures.models';
import type { Exercise } from '../../services/exercises/exercises.models';
import { noExerciseTags } from '../../services/exercises/exerciseTags.models';
import { ExerciseCatalogStore } from '../../stores/exerciseCatalog.store';
import { ExercisePicker } from './ExercisePicker';

const exercises: readonly Exercise[] = [
  { id: '1', name: 'Жим лёжа', used: true, measures: defaultMeasures, ...noExerciseTags, muscleGroups: ['chest'] },
  {
    id: '2',
    name: 'Присед',
    used: true,
    measures: defaultMeasures,
    ...noExerciseTags,
    muscleGroups: ['legs'],
    customTags: ['дом']
  },
  {
    id: '3',
    name: 'Становая тяга',
    used: true,
    measures: defaultMeasures,
    ...noExerciseTags,
    archivedAt: '2026-01-01T00:00:00.000Z'
  }
];

function createCatalog(): ExerciseCatalogStore {
  const catalog = new ExerciseCatalogStore();
  catalog.set(exercises);
  return catalog;
}

// «Присед» уже добавлен, остальное добавилось бы.
function pickExercise(exercise: Exercise): string | undefined {
  return exercise.name === 'Присед' ? 'Упражнение «Присед» уже в плане' : undefined;
}

const meta = {
  title: 'Blocks/ExercisePicker',
  component: ExercisePicker,
  args: {
    catalog: createCatalog(),
    onClose: () => null,
    onPick: pickExercise,
    title: 'Добавить упражнение'
  }
} satisfies Meta<typeof ExercisePicker>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Plan: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('dialog', { name: 'Добавить упражнение' })).toBeVisible();
    const catalog = within(canvas.getByRole('region', { name: 'Из справочника' }));
    await expect(catalog.getAllByRole('button').map(button => button.textContent)).toEqual(['Жим лёжа', 'Присед']);
    await expect(canvas.queryByRole('region', { name: 'В этой тренировке' })).not.toBeInTheDocument();
  }
};

export const Workout: Story = {
  args: {
    addedSection: { title: 'В этой тренировке', names: ['Присед', 'Жим лёжа'], onSelect: () => null },
    title: 'Другое упражнение'
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('dialog', { name: 'Другое упражнение' })).toBeVisible();
    const added = within(canvas.getByRole('region', { name: 'В этой тренировке' }));
    await expect(added.getAllByRole('button').map(button => button.textContent)).toEqual(['1. Присед', '2. Жим лёжа']);
  }
};

export const Repeat: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Присед' }));
    await expect(canvas.getByRole('status')).toHaveTextContent('Упражнение «Присед» уже в плане');
    await expect(canvas.queryByRole('region', { name: 'В этой тренировке' })).not.toBeInTheDocument();
  }
};

export const NewExercise: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole('textbox', { name: 'Поиск упражнения' }), 'Тяга сумо');
    await userEvent.click(canvas.getByRole('button', { name: 'Новое упражнение' }));
    await expect(canvas.getByRole('dialog', { name: 'Новое упражнение' })).toBeVisible();
    await expect(canvas.getByRole('textbox', { name: 'Название' })).toHaveValue('Тяга сумо');
    await expect(canvas.getByRole('group', { name: 'Меры подхода' })).toHaveTextContent('Вес, кг · Повторы');
    await expect(canvas.getByRole('checkbox', { name: 'дом' })).not.toBeChecked();
    await expect(canvas.queryByRole('region', { name: 'В этой тренировке' })).not.toBeInTheDocument();
  }
};
