import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { Exercise } from '../../../services/exercises/exercises.models';
import { ExercisesArchiveName } from '../ArchiveName/Exercises-ArchiveName';
import { ExercisesDelete } from '../Delete/Exercises-Delete';
import { ExercisesRestore } from '../Restore/Exercises-Restore';

import './Exercises-ArchiveItem.scss';

const cnExercisesArchiveItem = cn('Exercises', 'ArchiveItem');

type ExercisesArchiveItemProps = {
  readonly exercise: Exercise;
  readonly restoring: boolean;
  onRestore(exercise: Exercise): void;
  onDelete(exercise: Exercise): void;
};

export const ExercisesArchiveItem: FC<ExercisesArchiveItemProps> = ({ exercise, restoring, onRestore, onDelete }) => {
  return (
    <li className={cnExercisesArchiveItem()}>
      <ExercisesArchiveName name={exercise.name} />
      <ExercisesRestore disabled={restoring} exercise={exercise} onRestore={onRestore} />
      {!exercise.used && <ExercisesDelete disabled={restoring} exercise={exercise} onDelete={onDelete} />}
    </li>
  );
};
