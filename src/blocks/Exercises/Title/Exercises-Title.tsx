import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-Title.scss';

const cnExercisesTitle = cn('Exercises', 'Title');

type ExercisesTitleProps = {
  readonly children: ReactNode;
};

export const ExercisesTitle: FC<ExercisesTitleProps> = ({ children }) => {
  return <h1 className={cnExercisesTitle()}>{children}</h1>;
};
