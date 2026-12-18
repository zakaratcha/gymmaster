import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';
import { DialogActions } from '../../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../../Dialog/Content/Dialog-Content';
import { Dialog } from '../../Dialog/Dialog';
import { DialogTitle } from '../../Dialog/Title/Dialog-Title';
import { WorkoutSessionError } from '../Error/WorkoutSession-Error';

import './WorkoutSession-CancelDialog.scss';

const cnWorkoutSession = cn('WorkoutSession');

type WorkoutSessionCancelDialogProps = {
  readonly cancelling: boolean;
  readonly error?: string;
  onCancel(): void;
  onConfirm(): void;
};

export const WorkoutSessionCancelDialog: FC<WorkoutSessionCancelDialogProps> = ({
  cancelling,
  error,
  onCancel,
  onConfirm
}) => {
  return (
    <Dialog
      ariaLabel='Отмена тренировки'
      className={cnWorkoutSession('CancelDialog')}
      closable
      closeDisabled={cancelling}
      onCancel={onCancel}
    >
      <DialogTitle>Отменить тренировку?</DialogTitle>
      <DialogContent>
        <p>Тренировка и введённые данные будут удалены без сохранения в историю.</p>
        {error !== undefined && <WorkoutSessionError error={error} />}
      </DialogContent>
      <DialogActions>
        <Button disabled={cancelling} onClick={onCancel} type='button'>
          Вернуться к тренировке
        </Button>
        <Button color='danger' disabled={cancelling} onClick={onConfirm} type='button'>
          Отменить тренировку
        </Button>
      </DialogActions>
    </Dialog>
  );
};
