import { type FC, type ReactNode, type SyntheticEvent, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { Measure } from '../../../services/exercises/exerciseMeasures.models';
import type { ExerciseFormStore } from '../../../stores/exerciseForm.store';
import { ExerciseFields } from '../../ExerciseFields/ExerciseFields';

import './ExercisePicker-NewExercise.scss';

const cnExercisePickerNewExercise = cn('ExercisePicker', 'NewExercise');

type ExercisePickerNewExerciseProps = {
  /** Сообщение формы и кнопки под полями. */
  readonly actions: ReactNode;
  readonly form: ExerciseFormStore;
  readonly submitting: boolean;
  onDeleteMeasure(measure: Measure): void;
  onNameChange(): void;
  onSubmit(): void;
};

export const ExercisePickerNewExercise: FC<ExercisePickerNewExerciseProps> = ({
  actions,
  form,
  submitting,
  onDeleteMeasure,
  onNameChange,
  onSubmit
}) => {
  const handleSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      event.preventDefault();
      onSubmit();
    },
    [onSubmit]
  );

  return (
    <form className={cnExercisePickerNewExercise()} onSubmit={handleSubmit}>
      <ExerciseFields
        disabled={submitting}
        form={form}
        nameAutoFocus
        onDeleteMeasure={onDeleteMeasure}
        onNameChange={onNameChange}
      />
      {actions}
    </form>
  );
};
