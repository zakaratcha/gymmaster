import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { WorkoutSessionExercise } from '../../../services/workoutSessions/workoutSessions.models';
import { WorkoutSessionEmpty } from '../Empty/WorkoutSession-Empty';
import { WorkoutSessionExerciseCard } from '../ExerciseCard/WorkoutSession-ExerciseCard';
import { WorkoutSessionSectionTitle } from '../SectionTitle/WorkoutSession-SectionTitle';

import './WorkoutSession-ExerciseList.scss';

const cnWorkoutSessionExerciseList = cn('WorkoutSession', 'ExerciseList');

type WorkoutSessionExerciseListProps = {
  readonly exercises: readonly WorkoutSessionExercise[];
  onOpenHistory(exerciseId: string): void;
};

export const WorkoutSessionExerciseList: FC<WorkoutSessionExerciseListProps> = ({ exercises, onOpenHistory }) => {
  return (
    <section className={cnWorkoutSessionExerciseList()}>
      <WorkoutSessionSectionTitle>Фактические упражнения</WorkoutSessionSectionTitle>

      {exercises.length === 0 && <WorkoutSessionEmpty>Упражнения не добавлены</WorkoutSessionEmpty>}

      {exercises.map((exercise, exercisePosition) => (
        <WorkoutSessionExerciseCard
          exercise={exercise}
          exercisePosition={exercisePosition}
          key={`${exercise.exerciseId}-${exercisePosition}`}
          onOpenHistory={onOpenHistory}
        />
      ))}
    </section>
  );
};
