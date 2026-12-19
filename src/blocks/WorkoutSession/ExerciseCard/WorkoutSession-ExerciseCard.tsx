import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { WorkoutSessionExercise } from '../../../services/workoutSessions/workoutSessions.models';
import { WorkoutSessionCompletedSet } from '../CompletedSet/WorkoutSession-CompletedSet';
import { WorkoutSessionExerciseHeader } from '../ExerciseHeader/WorkoutSession-ExerciseHeader';
import { WorkoutSessionExerciseHistory } from '../ExerciseHistory/WorkoutSession-ExerciseHistory';
import { WorkoutSessionSetList } from '../SetList/WorkoutSession-SetList';

import './WorkoutSession-ExerciseCard.scss';

const cnWorkoutSessionExerciseCard = cn('WorkoutSession', 'ExerciseCard');

type WorkoutSessionExerciseCardProps = {
  readonly exercise: WorkoutSessionExercise;
  readonly exercisePosition: number;
  onOpenHistory(exerciseId: string): void;
};

export const WorkoutSessionExerciseCard: FC<WorkoutSessionExerciseCardProps> = ({
  exercise,
  exercisePosition,
  onOpenHistory
}) => {
  const handleOpenHistory = useCallback(() => {
    onOpenHistory(exercise.exerciseId);
  }, [exercise.exerciseId, onOpenHistory]);

  return (
    <article className={cnWorkoutSessionExerciseCard()}>
      <WorkoutSessionExerciseHeader>
        <strong>
          {exercisePosition + 1}. {exercise.exerciseName}
        </strong>
        <WorkoutSessionExerciseHistory exerciseName={exercise.exerciseName} onOpen={handleOpenHistory} />
      </WorkoutSessionExerciseHeader>

      <WorkoutSessionSetList>
        {exercise.sets.map((set, setPosition) => (
          <WorkoutSessionCompletedSet key={set.id} setPosition={setPosition} values={set.values} />
        ))}
      </WorkoutSessionSetList>
    </article>
  );
};
