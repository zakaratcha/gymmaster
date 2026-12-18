import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { Exercise } from '../../../services/exercises/exercises.models';
import { DialogActions } from '../../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../../Dialog/Content/Dialog-Content';
import { Dialog } from '../../Dialog/Dialog';
import { DialogTitle } from '../../Dialog/Title/Dialog-Title';
import { ExercisesArchiveCancel } from '../ArchiveCancel/Exercises-ArchiveCancel';
import { ExercisesArchiveConfirm } from '../ArchiveConfirm/Exercises-ArchiveConfirm';

const cnExercisesArchiveDialog = cn('Exercises', 'ArchiveDialog');

type ExercisesArchiveDialogProps = {
  readonly exercise: Exercise;
  readonly error: string | undefined;
  readonly submitting: boolean;
  onCancel(): void;
  onConfirm(): void;
};

export const ExercisesArchiveDialog: FC<ExercisesArchiveDialogProps> = ({
  exercise,
  error,
  submitting,
  onCancel,
  onConfirm
}) => {
  return (
    <Dialog
      ariaLabel='Архивировать упражнение?'
      className={cnExercisesArchiveDialog()}
      closable
      closeDisabled={submitting}
      onCancel={onCancel}
    >
      <DialogTitle>Архивировать упражнение?</DialogTitle>
      <DialogContent>
        <p>«{exercise.name}» скроется из справочника, но сохранится в истории.</p>
        {error !== undefined && <p role='alert'>{error}</p>}
      </DialogContent>
      <DialogActions>
        <ExercisesArchiveCancel disabled={submitting} onClick={onCancel} />
        <ExercisesArchiveConfirm submitting={submitting} onClick={onConfirm} />
      </DialogActions>
    </Dialog>
  );
};
