import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Loading } from '../../Loading/Loading';

import './Exercises-Loading.scss';

const cnExercisesLoading = cn('Exercises', 'Loading');

export const ExercisesLoading: FC = () => {
  return <Loading className={cnExercisesLoading()} visible />;
};
