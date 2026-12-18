import { type FC, type ReactNode, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';

import './ExercisePicker-Option.scss';

const cnExercisePickerOption = cn('ExercisePicker', 'Option');

type ExercisePickerOptionProps = {
  readonly children: ReactNode;
  readonly disabled: boolean;
  readonly value: string;
  onSelect(value: string): void;
};

export const ExercisePickerOption: FC<ExercisePickerOptionProps> = ({ children, disabled, value, onSelect }) => {
  const handleClick = useCallback(() => {
    onSelect(value);
  }, [onSelect, value]);

  return (
    <Button className={cnExercisePickerOption()} disabled={disabled} onClick={handleClick} type='button'>
      {children}
    </Button>
  );
};
