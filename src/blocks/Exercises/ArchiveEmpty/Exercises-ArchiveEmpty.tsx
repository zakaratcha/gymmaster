import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-ArchiveEmpty.scss';

const cnExercisesArchiveEmpty = cn('Exercises', 'ArchiveEmpty');

type ExercisesArchiveEmptyProps = {
  readonly searchActive: boolean;
};

export const ExercisesArchiveEmpty: FC<ExercisesArchiveEmptyProps> = ({ searchActive }) => {
  return <p className={cnExercisesArchiveEmpty()}>{searchActive ? 'Ничего не найдено' : 'Архив пуст'}</p>;
};
