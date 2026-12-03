import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { Exercise } from '../../../services/exercises/exercises.models';
import { Button } from '../../Button/Button';
import { DialogActions } from '../../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../../Dialog/Content/Dialog-Content';
import { Dialog } from '../../Dialog/Dialog';
import { DialogTitle } from '../../Dialog/Title/Dialog-Title';
import { WorkoutSessionPickerOption } from '../PickerOption/WorkoutSession-PickerOption';
import { WorkoutSessionSectionTitle } from '../SectionTitle/WorkoutSession-SectionTitle';
import type { DraftExercise } from '../types';

import './WorkoutSession-ExercisePicker.scss';

const cnWorkoutSession = cn('WorkoutSession');

type WorkoutSessionExercisePickerProps = {
  readonly drafts: readonly DraftExercise[];
  readonly exercises: readonly Exercise[];
  readonly mutationDisabled: boolean;
  onAdd(exerciseId: string): void;
  onClose(): void;
  onSelect(exercisePosition: number): void;
};

export const WorkoutSessionExercisePicker: FC<WorkoutSessionExercisePickerProps> = ({
  drafts,
  exercises,
  mutationDisabled,
  onAdd,
  onClose,
  onSelect
}) => {
  const handleSelect = useCallback(
    (value: string) => {
      onSelect(Number(value));
    },
    [onSelect]
  );

  return (
    <Dialog ariaLabel='Другое упражнение' className={cnWorkoutSession('ExercisePicker')} onCancel={onClose}>
      <DialogTitle>{drafts.length > 0 ? 'Другое упражнение' : 'Добавить упражнение'}</DialogTitle>
      <DialogContent>
        {drafts.length > 0 && (
          <section aria-label='В этой тренировке'>
            <WorkoutSessionSectionTitle>В этой тренировке</WorkoutSessionSectionTitle>
            {drafts.map((draft, exercisePosition) => (
              <WorkoutSessionPickerOption
                disabled={false}
                key={`${draft.exerciseId}-${exercisePosition}`}
                value={`${exercisePosition}`}
                onSelect={handleSelect}
              >
                {exercisePosition + 1}. {draft.exerciseName}
              </WorkoutSessionPickerOption>
            ))}
          </section>
        )}
        <section aria-label='Из справочника'>
          <WorkoutSessionSectionTitle>Из справочника</WorkoutSessionSectionTitle>
          {exercises.map(exercise => (
            <WorkoutSessionPickerOption
              disabled={mutationDisabled}
              key={exercise.id}
              value={exercise.id}
              onSelect={onAdd}
            >
              {exercise.name}
            </WorkoutSessionPickerOption>
          ))}
        </section>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} type='button'>
          Закрыть
        </Button>
      </DialogActions>
    </Dialog>
  );
};
