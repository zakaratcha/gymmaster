import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { type ExercisesView } from '../types';

import './Exercises-ViewOption.scss';

const cnExercisesViewOption = cn('Exercises', 'ViewOption');

type ExercisesViewOptionProps = {
  readonly label: string;
  readonly pressed: boolean;
  readonly view: ExercisesView;
  onSelect(view: ExercisesView): void;
};

export const ExercisesViewOption: FC<ExercisesViewOptionProps> = ({ label, pressed, view, onSelect }) => {
  const handleClick = useCallback(() => {
    onSelect(view);
  }, [onSelect, view]);

  return (
    <button aria-pressed={pressed} className={cnExercisesViewOption()} onClick={handleClick} type='button'>
      {label}
    </button>
  );
};
