import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import { formatSessionTimestamp } from '../../../services/util/format.utils';
import type { WorkoutSession } from '../../../services/workoutSessions/workoutSessions.models';
import { Button } from '../../Button/Button';
import { DialogActions } from '../../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../../Dialog/Content/Dialog-Content';
import { Dialog } from '../../Dialog/Dialog';
import { DialogTitle } from '../../Dialog/Title/Dialog-Title';
import { ClientHubActiveWorkoutInfo } from '../ActiveWorkoutInfo/ClientHub-ActiveWorkoutInfo';
import { ClientHubActiveWorkoutTag } from '../ActiveWorkoutTag/ClientHub-ActiveWorkoutTag';
import { ClientHubActiveWorkoutTime } from '../ActiveWorkoutTime/ClientHub-ActiveWorkoutTime';
import { ClientHubConflictChoices } from '../ConflictChoices/ClientHub-ConflictChoices';
import { ClientHubStartError } from '../StartError/ClientHub-StartError';

import './ClientHub-ConflictDialog.scss';

const cnClientHub = cn('ClientHub');

export type ClientHubConflictStep = 'choice' | 'confirmCancel' | 'completedElsewhere';

type ClientHubConflictDialogProps = {
  readonly busy: boolean;
  readonly error: string | undefined;
  readonly session: WorkoutSession;
  readonly step: ClientHubConflictStep;
  onCancelBack(): void;
  onCancelConfirm(): void;
  onCancelRequest(): void;
  onClose(): void;
  onComplete(): void;
  onOpen(): void;
};

export const ClientHubConflictDialog: FC<ClientHubConflictDialogProps> = ({
  busy,
  error,
  session,
  step,
  onCancelBack,
  onCancelConfirm,
  onCancelRequest,
  onClose,
  onComplete,
  onOpen
}) => {
  return (
    <Dialog
      ariaLabel='У клиента уже идёт тренировка'
      className={cnClientHub('ConflictDialog')}
      closable
      closeDisabled={busy}
      onCancel={onClose}
    >
      <DialogTitle>У клиента уже идёт тренировка</DialogTitle>
      <DialogContent>
        {step === 'choice' && (
          <>
            <ClientHubActiveWorkoutInfo>
              <ClientHubActiveWorkoutTag>{session.splitTag}</ClientHubActiveWorkoutTag>
              <ClientHubActiveWorkoutTime>с {formatSessionTimestamp(session.startedAt)}</ClientHubActiveWorkoutTime>
            </ClientHubActiveWorkoutInfo>
            <ClientHubConflictChoices>
              <Button color='primary' disabled={busy} onClick={onOpen} type='button'>
                Открыть текущую
              </Button>
              <Button disabled={busy} onClick={onComplete} type='button'>
                Завершить текущую
              </Button>
              <Button color='danger' disabled={busy} onClick={onCancelRequest} type='button'>
                Отменить текущую
              </Button>
            </ClientHubConflictChoices>
          </>
        )}
        {step === 'confirmCancel' && <p>Тренировка и введённые данные будут удалены без сохранения в историю.</p>}
        {error !== undefined && <ClientHubStartError>{error}</ClientHubStartError>}
      </DialogContent>
      <DialogActions>
        {(step === 'choice' || step === 'completedElsewhere') && (
          <Button disabled={busy} onClick={onClose} type='button'>
            Закрыть
          </Button>
        )}
        {step === 'confirmCancel' && (
          <>
            <Button disabled={busy} onClick={onCancelBack} type='button'>
              Назад
            </Button>
            <Button color='danger' disabled={busy} onClick={onCancelConfirm} type='button'>
              Отменить тренировку
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};
