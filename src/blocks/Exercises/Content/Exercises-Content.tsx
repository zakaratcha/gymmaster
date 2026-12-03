import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-Content.scss';

const cnExercisesContent = cn('Exercises', 'Content');

type ExercisesContentProps = {
  readonly children: ReactNode;
};

export const ExercisesContent: FC<ExercisesContentProps> = ({ children }) => {
  return <div className={cnExercisesContent()}>{children}</div>;
};
