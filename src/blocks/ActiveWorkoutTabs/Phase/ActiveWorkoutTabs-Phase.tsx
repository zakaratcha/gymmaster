import { type FC } from 'react';
import { observer } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';
import { StopwatchIcon } from '@radix-ui/react-icons';

import { workoutRests } from '../../../stores/workoutRest.store';

import './ActiveWorkoutTabs-Phase.scss';

const cnActiveWorkoutTabsPhase = cn('ActiveWorkoutTabs', 'Phase');

type ActiveWorkoutTabsPhaseProps = {
  readonly sessionId: string;
};

/** Метка фазы отдыха тренировки: «Отдых» или «Пора»; до первого отдыха ничего. */
export const ActiveWorkoutTabsPhase: FC<ActiveWorkoutTabsPhaseProps> = observer(({ sessionId }) => {
  const phase = workoutRests.phase(sessionId);
  if (phase === 'idle') {
    return null;
  }

  const running = phase === 'running';
  return (
    <span className={cnActiveWorkoutTabsPhase({ phase })}>
      <StopwatchIcon aria-hidden='true' />
      {running ? 'Отдых' : 'Пора'}
    </span>
  );
});
