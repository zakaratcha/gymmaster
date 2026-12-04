import { type FC, useCallback } from 'react';
import { observer } from 'mobx-react-lite';
import { cn } from '@bem-react/classname';

import type { WorkoutRestSource } from '../../../services/workoutSessions/workoutRest.models';
import { formatRestClock } from '../../../services/workoutSessions/workoutRest.utils';
import { workoutRests } from '../../../stores/workoutRest.store';
import { Button } from '../../Button/Button';

import './WorkoutSession-Rest.scss';

const cnWorkoutSessionRest = cn('WorkoutSession', 'Rest');

type WorkoutSessionRestProps = {
  readonly sessionId: string;
  readonly durationSeconds: number;
  readonly source: WorkoutRestSource;
};

export const WorkoutSessionRest: FC<WorkoutSessionRestProps> = observer(({ sessionId, durationSeconds, source }) => {
  const handleStart = useCallback(() => {
    workoutRests.start(sessionId, durationSeconds);
  }, [durationSeconds, sessionId]);

  const handleSkip = useCallback(() => {
    workoutRests.skip(sessionId);
  }, [sessionId]);

  const phase = workoutRests.phase(sessionId);
  const running = phase === 'running';
  const seconds = running ? workoutRests.remainingSeconds(sessionId) : durationSeconds;
  let statusText = '';
  if (phase === 'running') {
    statusText = 'Идёт отдых';
  }
  if (phase === 'due') {
    statusText = 'Пора';
  }

  return (
    <section aria-label='Отдых' className={cnWorkoutSessionRest({ phase })}>
      <p>
        {source === 'plan' ? 'Отдых по плану' : 'Отдых по умолчанию'}: {durationSeconds} с
      </p>
      <strong>{formatRestClock(seconds)}</strong>
      <span role='status'>{statusText}</span>
      <div>
        {running ? (
          <>
            <Button color='secondary' onClick={handleStart} size='s' type='button'>
              Сброс
            </Button>
            <Button color='ghost' onClick={handleSkip} size='s' type='button'>
              Пропустить отдых
            </Button>
          </>
        ) : (
          <Button color='secondary' onClick={handleStart} size='s' type='button'>
            Старт отдыха
          </Button>
        )}
      </div>
    </section>
  );
});
