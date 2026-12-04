import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';
import { NavLink } from 'react-router-dom';

import { ActiveWorkoutTabsPhase } from '../Phase/ActiveWorkoutTabs-Phase';
import { ActiveWorkoutTabsTabName } from '../TabName/ActiveWorkoutTabs-TabName';

import './ActiveWorkoutTabs-Tab.scss';

const cnActiveWorkoutTabsTab = cn('ActiveWorkoutTabs', 'Tab');

type ActiveWorkoutTabsTabProps = {
  readonly label: string;
  readonly to: string;
  readonly live?: boolean;
  // Тренировка таба: рядом с именем — метка фазы её отдыха.
  readonly sessionId?: string;
};

export const ActiveWorkoutTabsTab: FC<ActiveWorkoutTabsTabProps> = ({ label, to, live = false, sessionId }) => {
  const createClassName = useCallback(
    ({ isActive }: { isActive: boolean }) => cnActiveWorkoutTabsTab({ active: isActive, live }),
    [live]
  );

  return (
    <NavLink className={createClassName} to={to}>
      <ActiveWorkoutTabsTabName>{label}</ActiveWorkoutTabsTabName>
      {sessionId !== undefined && <ActiveWorkoutTabsPhase sessionId={sessionId} />}
    </NavLink>
  );
};
