import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-ArchiveEmpty.scss';

const cnExercisesArchiveEmpty = cn('Exercises', 'ArchiveEmpty');

type ExercisesArchiveEmptyProps = {
  readonly filterActive: boolean;
};

export const ExercisesArchiveEmpty: FC<ExercisesArchiveEmptyProps> = ({ filterActive }) => {
  return <p className={cnExercisesArchiveEmpty()}>{filterActive ? 'Ничего не найдено' : 'Архив пуст'}</p>;
};
