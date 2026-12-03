import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-ArchiveTitle.scss';

const cnExercisesArchiveTitle = cn('Exercises', 'ArchiveTitle');

export const ExercisesArchiveTitle: FC = () => {
  return <h2 className={cnExercisesArchiveTitle()}>Архив</h2>;
};
