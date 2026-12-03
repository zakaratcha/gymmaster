import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './SplitTagManager-RowActions.scss';

const cnSplitTagManagerRowActions = cn('SplitTagManager', 'RowActions');

type SplitTagManagerRowActionsProps = {
  readonly children: ReactNode;
};

export const SplitTagManagerRowActions: FC<SplitTagManagerRowActionsProps> = ({ children }) => {
  return <div className={cnSplitTagManagerRowActions()}>{children}</div>;
};
