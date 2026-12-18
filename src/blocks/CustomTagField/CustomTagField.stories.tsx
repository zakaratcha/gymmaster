import { observer, useLocalObservable } from 'mobx-react-lite';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { FC } from 'react';

import { cleanCustomTags, resolveCustomTag, sortCustomTags } from '../../services/exercises/exerciseTags.utils';
import { CustomTagField, type CustomTagFieldEntry, type CustomTagFieldProps } from './CustomTagField';

type CustomTagFieldStoryState = {
  inputValue: string;
  tags: readonly string[];
  value: readonly string[];
  addTag(): void;
  setInputValue(value: string): void;
  setValue(value: readonly string[]): void;
};

const CustomTagFieldStory: FC<CustomTagFieldProps> = observer(props => {
  const state = useLocalObservable<CustomTagFieldStoryState>(() => ({
    inputValue: props.entry?.inputValue ?? '',
    tags: props.tags,
    value: props.value,
    addTag() {
      const tag = resolveCustomTag(this.tags, this.inputValue);
      this.inputValue = '';
      if (tag !== undefined) {
        this.tags = sortCustomTags(cleanCustomTags([...this.tags, tag]));
        this.value = cleanCustomTags([...this.value, tag]);
      }
    },
    setInputValue(value) {
      this.inputValue = value;
    },
    setValue(value) {
      this.value = value;
    }
  }));

  return (
    <CustomTagField
      {...props}
      entry={
        props.entry && {
          ...props.entry,
          inputValue: state.inputValue,
          onAdd: state.addTag,
          onInputChange: state.setInputValue
        }
      }
      tags={state.tags}
      value={state.value}
      onChange={state.setValue}
    />
  );
});

const storyEntry: CustomTagFieldEntry = {
  inputId: 'story-custom-tag',
  inputValue: '',
  onAdd: () => null,
  onInputChange: () => null
};

const meta = {
  title: 'Blocks/CustomTagField',
  component: CustomTagField,
  args: {
    onChange: () => null,
    tags: [],
    value: []
  },
  render: args => <CustomTagFieldStory {...args} />
} satisfies Meta<typeof CustomTagField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {
    entry: storyEntry
  }
};

export const Selected: Story = {
  args: {
    entry: storyEntry,
    tags: ['дом', 'Ёлка', 'Резинка'],
    value: ['Резинка']
  }
};

export const Disabled: Story = {
  args: {
    disabled: true,
    entry: storyEntry,
    tags: ['дом', 'Ёлка', 'Резинка'],
    value: ['Резинка']
  }
};

export const LongTag: Story = {
  args: {
    entry: storyEntry,
    tags: ['Реабилитация после травмы плеча, только с очень лёгкой резинкой и под присмотром тренера', 'дом'],
    value: ['Реабилитация после травмы плеча, только с очень лёгкой резинкой и под присмотром тренера']
  }
};

export const WithoutEntry: Story = {
  args: {
    tags: ['дом', 'Ёлка', 'Резинка'],
    value: ['Резинка']
  }
};
