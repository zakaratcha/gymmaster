import { type FC, type ReactNode } from 'react';
import { cn } from '@bem-react/classname';

import './Exercises-Main.scss';

const cnExercisesMain = cn('Exercises', 'Main');

type ExercisesMainProps = {
  readonly children: ReactNode;
};

export const ExercisesMain: FC<ExercisesMainProps> = ({ children }) => {
  return <main className={cnExercisesMain()}>{children}</main>;
};
