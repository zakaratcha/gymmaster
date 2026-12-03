import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-ArchiveList.scss';

const cnExercisesArchiveList = cn('Exercises', 'ArchiveList');

type ExercisesArchiveListProps = {
  readonly children: ReactNode;
};

export const ExercisesArchiveList: FC<ExercisesArchiveListProps> = ({ children }) => {
  return <ul className={cnExercisesArchiveList()}>{children}</ul>;
};
