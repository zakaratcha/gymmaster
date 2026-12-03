import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { type ExercisesView } from '../types';
import { ExercisesViewOption } from '../ViewOption/Exercises-ViewOption';

import './Exercises-ViewSwitch.scss';

const cnExercisesViewSwitch = cn('Exercises', 'ViewSwitch');

type ExercisesViewSwitchProps = {
  readonly view: ExercisesView;
  onChange(view: ExercisesView): void;
};

export const ExercisesViewSwitch: FC<ExercisesViewSwitchProps> = ({ view, onChange }) => {
  return (
    <div className={cnExercisesViewSwitch()}>
      <ExercisesViewOption label='Справочник' pressed={view === 'active'} view='active' onSelect={onChange} />
      <ExercisesViewOption label='Архив' pressed={view === 'archive'} view='archive' onSelect={onChange} />
    </div>
  );
};
