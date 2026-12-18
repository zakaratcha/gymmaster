import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { Exercise } from '../../../services/exercises/exercises.models';
import { DialogActions } from '../../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../../Dialog/Content/Dialog-Content';
import { Dialog } from '../../Dialog/Dialog';
import { DialogTitle } from '../../Dialog/Title/Dialog-Title';
import { ExercisesDeleteCancel } from '../DeleteCancel/Exercises-DeleteCancel';
import { ExercisesDeleteConfirm } from '../DeleteConfirm/Exercises-DeleteConfirm';

const cnExercisesDeleteDialog = cn('Exercises', 'DeleteDialog');

type ExercisesDeleteDialogProps = {
  readonly exercise: Exercise;
  readonly error: string | undefined;
  readonly submitting: boolean;
  onCancel(): void;
  onConfirm(): void;
};

export const ExercisesDeleteDialog: FC<ExercisesDeleteDialogProps> = ({
  exercise,
  error,
  submitting,
  onCancel,
  onConfirm
}) => {
  return (
    <Dialog
      ariaLabel='Удалить упражнение?'
      className={cnExercisesDeleteDialog()}
      closable
      closeDisabled={submitting}
      onCancel={onCancel}
    >
      <DialogTitle>Удалить упражнение?</DialogTitle>
      <DialogContent>
        <p>
          {exercise.used
            ? `«${exercise.name}» используется в планах или тренировках, поэтому перейдёт в архив. Планы и история сохранятся.`
            : `«${exercise.name}» не используется в планах и тренировках. Оно удалится насовсем, вернуть его будет нельзя.`}
        </p>
        {error !== undefined && <p role='alert'>{error}</p>}
      </DialogContent>
      <DialogActions>
        <ExercisesDeleteCancel disabled={submitting} onClick={onCancel} />
        <ExercisesDeleteConfirm submitting={submitting} used={exercise.used} onClick={onConfirm} />
      </DialogActions>
    </Dialog>
  );
};
