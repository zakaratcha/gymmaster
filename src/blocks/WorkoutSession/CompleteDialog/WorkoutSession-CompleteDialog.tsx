import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { CompletionSummary } from '../../../services/workoutSessions/completionSummary.models';
import { Button } from '../../Button/Button';
import { DialogActions } from '../../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../../Dialog/Content/Dialog-Content';
import { Dialog } from '../../Dialog/Dialog';
import { DialogTitle } from '../../Dialog/Title/Dialog-Title';
import { WorkoutSessionError } from '../Error/WorkoutSession-Error';
import { WorkoutSessionMetaLabel } from '../MetaLabel/WorkoutSession-MetaLabel';
import { WorkoutSessionMetaRow } from '../MetaRow/WorkoutSession-MetaRow';

import './WorkoutSession-CompleteDialog.scss';

const cnWorkoutSession = cn('WorkoutSession');

type WorkoutSessionCompleteDialogProps = {
  readonly summary: CompletionSummary;
  readonly completing: boolean;
  readonly error?: string;
  readonly errorDetail?: string;
  onCancel(): void;
  onConfirm(): void;
};

export const WorkoutSessionCompleteDialog: FC<WorkoutSessionCompleteDialogProps> = ({
  summary,
  completing,
  error,
  errorDetail,
  onCancel,
  onConfirm
}) => {
  return (
    <Dialog
      ariaLabel='Завершение тренировки'
      className={cnWorkoutSession('CompleteDialog')}
      closable
      closeDisabled={completing}
      onCancel={onCancel}
    >
      <DialogTitle>Завершить тренировку?</DialogTitle>
      <DialogContent>
        <WorkoutSessionMetaRow>
          <WorkoutSessionMetaLabel>Длительность</WorkoutSessionMetaLabel>
          <span>{summary.duration}</span>
        </WorkoutSessionMetaRow>
        <WorkoutSessionMetaRow>
          <WorkoutSessionMetaLabel>Выполнение плана</WorkoutSessionMetaLabel>
          <span>{summary.planCompletion}</span>
        </WorkoutSessionMetaRow>
        <WorkoutSessionMetaRow>
          <WorkoutSessionMetaLabel>Объём</WorkoutSessionMetaLabel>
          <span>{summary.volume}</span>
        </WorkoutSessionMetaRow>
        {summary.phrase !== undefined && <p>{summary.phrase}</p>}
        {summary.unmarked !== undefined && <p>{summary.unmarked}</p>}
        {error !== undefined && <WorkoutSessionError error={error} />}
        {errorDetail !== undefined && <WorkoutSessionError error={errorDetail} />}
      </DialogContent>
      <DialogActions>
        <Button disabled={completing} onClick={onCancel} type='button'>
          Отмена
        </Button>
        <Button color='primary' disabled={completing} onClick={onConfirm} type='button'>
          Завершить и сохранить
        </Button>
      </DialogActions>
    </Dialog>
  );
};
