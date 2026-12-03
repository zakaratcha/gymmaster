import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './SplitTagManager-Empty.scss';

const cnSplitTagManagerEmpty = cn('SplitTagManager', 'Empty');

export const SplitTagManagerEmpty: FC = () => {
  return <p className={cnSplitTagManagerEmpty()}>Тегов пока нет</p>;
};
