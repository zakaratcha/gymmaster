import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { Exercise } from '../../../services/exercises/exercises.models';
import { ExercisesArchiveEmpty } from '../ArchiveEmpty/Exercises-ArchiveEmpty';
import { ExercisesArchiveError } from '../ArchiveError/Exercises-ArchiveError';
import { ExercisesArchiveItem } from '../ArchiveItem/Exercises-ArchiveItem';
import { ExercisesArchiveList } from '../ArchiveList/Exercises-ArchiveList';
import { ExercisesArchiveTitle } from '../ArchiveTitle/Exercises-ArchiveTitle';

import './Exercises-Archive.scss';

const cnExercisesArchive = cn('Exercises', 'Archive');

type ExercisesArchiveProps = {
  readonly exercises: readonly Exercise[];
  readonly searchActive: boolean;
  readonly restoring: boolean;
  readonly error: string | undefined;
  onRestore(exercise: Exercise): void;
  onDelete(exercise: Exercise): void;
};

export const ExercisesArchive: FC<ExercisesArchiveProps> = ({
  exercises,
  searchActive,
  restoring,
  error,
  onRestore,
  onDelete
}) => {
  return (
    <section className={cnExercisesArchive()}>
      <ExercisesArchiveTitle />
      {error !== undefined && <ExercisesArchiveError error={error} />}
      {exercises.length === 0 ? (
        <ExercisesArchiveEmpty searchActive={searchActive} />
      ) : (
        <ExercisesArchiveList>
          {exercises.map(exercise => (
            <ExercisesArchiveItem
              key={exercise.id}
              exercise={exercise}
              restoring={restoring}
              onDelete={onDelete}
              onRestore={onRestore}
            />
          ))}
        </ExercisesArchiveList>
      )}
    </section>
  );
};
