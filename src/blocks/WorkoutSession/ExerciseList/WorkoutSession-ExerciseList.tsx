import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { WorkoutSessionEmpty } from '../Empty/WorkoutSession-Empty';
import { WorkoutSessionExerciseCard } from '../ExerciseCard/WorkoutSession-ExerciseCard';
import { WorkoutSessionSectionTitle } from '../SectionTitle/WorkoutSession-SectionTitle';
import type { DraftExercise } from '../types';

import './WorkoutSession-ExerciseList.scss';

const cnWorkoutSessionExerciseList = cn('WorkoutSession', 'ExerciseList');

type WorkoutSessionExerciseListProps = {
  readonly drafts: readonly DraftExercise[];
  onOpenHistory(exerciseId: string): void;
};

export const WorkoutSessionExerciseList: FC<WorkoutSessionExerciseListProps> = ({ drafts, onOpenHistory }) => {
  return (
    <section className={cnWorkoutSessionExerciseList()}>
      <WorkoutSessionSectionTitle>Фактические упражнения</WorkoutSessionSectionTitle>

      {drafts.length === 0 && <WorkoutSessionEmpty>Упражнения не добавлены</WorkoutSessionEmpty>}

      {drafts.map((draft, exercisePosition) => (
        <WorkoutSessionExerciseCard
          draft={draft}
          exercisePosition={exercisePosition}
          key={`${draft.exerciseId}-${exercisePosition}`}
          onOpenHistory={onOpenHistory}
        />
      ))}
    </section>
  );
};
