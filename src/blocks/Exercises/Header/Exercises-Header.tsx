import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-Header.scss';

const cnExercisesHeader = cn('Exercises', 'Header');

type ExercisesHeaderProps = {
  readonly children: ReactNode;
};

export const ExercisesHeader: FC<ExercisesHeaderProps> = ({ children }) => {
  return <header className={cnExercisesHeader()}>{children}</header>;
};
