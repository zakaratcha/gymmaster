import { type FC } from 'react';
import { cn } from '@bem-react/classname';

import type { SplitTagUsageResponse } from '../../../services/splitTags/splitTags.models';
import { Button } from '../../Button/Button';
import { DialogActions } from '../../Dialog/Actions/Dialog-Actions';
import { DialogContent } from '../../Dialog/Content/Dialog-Content';

import './SplitTagManager-DeleteConfirm.scss';

const cnSplitTagManagerDeleteConfirm = cn('SplitTagManager', 'DeleteConfirm');

type SplitTagManagerDeleteConfirmProps = {
  readonly deleting: boolean;
  readonly error: string | undefined;
  readonly tag: string;
  readonly usage: SplitTagUsageResponse | undefined;
  readonly usageError: string | undefined;
  onCancel(): void;
  onConfirm(): void;
  onUsageRetry(): void;
};

function formatUsage({ planCount, workoutSessionCount }: SplitTagUsageResponse): string {
  if (planCount + workoutSessionCount === 0) {
    return 'Тег не используется в планах и тренировках';
  }

  return `Используется: планов — ${planCount}, тренировок — ${workoutSessionCount}`;
}

export const SplitTagManagerDeleteConfirm: FC<SplitTagManagerDeleteConfirmProps> = ({
  deleting,
  error,
  tag,
  usage,
  usageError,
  onCancel,
  onConfirm,
  onUsageRetry
}) => {
  return (
    <div className={cnSplitTagManagerDeleteConfirm()}>
      <DialogContent>
        <p>Тег «{tag}» пропадёт из подсказок. Планы и тренировки с ним не изменятся.</p>
        {usage !== undefined && <p>{formatUsage(usage)}</p>}
        {usage === undefined && usageError === undefined && <p>Загрузка использования…</p>}
        {usageError !== undefined && (
          <p role='alert'>
            {usageError}{' '}
            <Button color='secondary' disabled={deleting} onClick={onUsageRetry} size='s' type='button'>
              Повторить
            </Button>
          </p>
        )}
        {error !== undefined && <p role='alert'>{error}</p>}
      </DialogContent>
      <DialogActions>
        <Button disabled={deleting} onClick={onCancel} type='button'>
          Отмена
        </Button>
        <Button color='danger' disabled={deleting || usage === undefined} onClick={onConfirm} type='button'>
          {deleting ? 'Удаление…' : 'Удалить'}
        </Button>
      </DialogActions>
    </div>
  );
};
