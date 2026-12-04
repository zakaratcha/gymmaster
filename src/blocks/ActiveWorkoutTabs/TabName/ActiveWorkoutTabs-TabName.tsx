import { type FC } from 'react';
import { cn } from '@bem-react/classname';

const cnActiveWorkoutTabsTabName = cn('ActiveWorkoutTabs', 'TabName');

type ActiveWorkoutTabsTabNameProps = {
  readonly children: string;
};

export const ActiveWorkoutTabsTabName: FC<ActiveWorkoutTabsTabNameProps> = ({ children }) => (
  <span className={cnActiveWorkoutTabsTabName()}>{children}</span>
);
