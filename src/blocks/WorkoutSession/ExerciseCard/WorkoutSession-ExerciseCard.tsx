import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { WorkoutSessionExerciseHeader } from '../ExerciseHeader/WorkoutSession-ExerciseHeader';
import { WorkoutSessionExerciseHistory } from '../ExerciseHistory/WorkoutSession-ExerciseHistory';
import { WorkoutSessionSetList } from '../SetList/WorkoutSession-SetList';
import { WorkoutSessionSetRow } from '../SetRow/WorkoutSession-SetRow';
import type { DraftExercise } from '../types';

import './WorkoutSession-ExerciseCard.scss';

const cnWorkoutSessionExerciseCard = cn('WorkoutSession', 'ExerciseCard');

type WorkoutSessionExerciseCardProps = {
  readonly draft: DraftExercise;
  readonly exercisePosition: number;
  onOpenHistory(exerciseId: string): void;
};

export const WorkoutSessionExerciseCard: FC<WorkoutSessionExerciseCardProps> = ({
  draft,
  exercisePosition,
  onOpenHistory
}) => {
  const handleOpenHistory = useCallback(() => {
    onOpenHistory(draft.exerciseId);
  }, [draft.exerciseId, onOpenHistory]);

  return (
    <article className={cnWorkoutSessionExerciseCard()}>
      <WorkoutSessionExerciseHeader>
        <strong>
          {exercisePosition + 1}. {draft.exerciseName}
        </strong>
        <WorkoutSessionExerciseHistory exerciseName={draft.exerciseName} onOpen={handleOpenHistory} />
      </WorkoutSessionExerciseHeader>

      <WorkoutSessionSetList>
        {draft.sets.map((set, setPosition) => (
          <WorkoutSessionSetRow
            exercisePosition={exercisePosition}
            key={setPosition}
            set={set}
            setPosition={setPosition}
          />
        ))}
      </WorkoutSessionSetList>
    </article>
  );
};
