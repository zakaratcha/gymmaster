import { observer, useLocalObservable } from 'mobx-react-lite';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { FC } from 'react';

import { SplitTagManager, type SplitTagManagerProps } from './SplitTagManager';

type SplitTagManagerStoryState = {
  tags: readonly string[];
  setTags(value: readonly string[]): void;
};

const SplitTagManagerStory: FC<SplitTagManagerProps> = observer(props => {
  const state = useLocalObservable<SplitTagManagerStoryState>(() => ({
    tags: props.tags,
    setTags(value) {
      this.tags = value;
    }
  }));

  return <SplitTagManager {...props} onTagsChange={state.setTags} tags={state.tags} />;
});

const meta = {
  title: 'Blocks/SplitTagManager',
  component: SplitTagManager,
  args: {
    clientId: 'story-client',
    tags: ['ноги', 'верх', 'ногм', 'день А'],
    onClose: () => null,
    onRenamed: () => null,
    onTagsChange: () => null
  }
} satisfies Meta<typeof SplitTagManager>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: args => <SplitTagManagerStory {...args} />
};

export const EmptyPool: Story = {
  args: {
    tags: []
  }
};
