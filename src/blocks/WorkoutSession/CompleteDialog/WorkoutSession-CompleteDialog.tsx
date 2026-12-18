import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import type { CompletionSummary } from '../../../services/workoutSessions/completionSummary.models';
import type { UnmarkedSetsChoice } from '../../../services/workoutSessions/workoutSessions.models';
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
  /** Без выбора — когда неотмеченных подходов нет. */
  onConfirm(unmarkedSets?: UnmarkedSetsChoice): void;
};

export const WorkoutSessionCompleteDialog: FC<WorkoutSessionCompleteDialogProps> = ({
  summary,
  completing,
  error,
  errorDetail,
  onCancel,
  onConfirm
}) => {
  const handleConfirm = useCallback(() => {
    onConfirm();
  }, [onConfirm]);

  const handleDelete = useCallback(() => {
    onConfirm('delete');
  }, [onConfirm]);

  const handleKeep = useCallback(() => {
    onConfirm('keep');
  }, [onConfirm]);

  const unmarked = summary.unmarked;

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
        {unmarked !== undefined && (
          <>
            <p>{unmarked.text}</p>
            <p>{unmarked.hint}</p>
          </>
        )}
        {error !== undefined && <WorkoutSessionError error={error} />}
        {errorDetail !== undefined && <WorkoutSessionError error={errorDetail} />}
      </DialogContent>
      <DialogActions vertical={unmarked !== undefined}>
        <Button disabled={completing} onClick={onCancel} type='button'>
          Отмена
        </Button>
        {unmarked === undefined ? (
          <Button color='primary' disabled={completing} onClick={handleConfirm} type='button'>
            Завершить и сохранить
          </Button>
        ) : (
          <>
            <Button disabled={completing} onClick={handleDelete} type='button'>
              Удалить неотмеченные и завершить
            </Button>
            <Button color='primary' disabled={completing} onClick={handleKeep} type='button'>
              Оставить и завершить
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};
