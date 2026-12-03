import { type FC, useCallback } from 'react';
import { cn } from '@bem-react/classname';

import { Button } from '../../Button/Button';
import { SplitTagManagerRowActions } from '../RowActions/SplitTagManager-RowActions';

import './SplitTagManager-Row.scss';

const cnSplitTagManagerRow = cn('SplitTagManager', 'Row');

type SplitTagManagerRowProps = {
  readonly disabled: boolean;
  readonly tag: string;
  onDelete(tag: string): void;
  onRename(tag: string): void;
};

export const SplitTagManagerRow: FC<SplitTagManagerRowProps> = ({ disabled, tag, onDelete, onRename }) => {
  const handleRename = useCallback(() => {
    onRename(tag);
  }, [onRename, tag]);

  const handleDelete = useCallback(() => {
    onDelete(tag);
  }, [onDelete, tag]);

  return (
    <div className={cnSplitTagManagerRow()}>
      <span>{tag}</span>
      <SplitTagManagerRowActions>
        <Button color='secondary' disabled={disabled} onClick={handleRename} size='s' type='button'>
          Переименовать
        </Button>
        <Button color='danger' disabled={disabled} onClick={handleDelete} size='s' type='button'>
          Удалить
        </Button>
      </SplitTagManagerRowActions>
    </div>
  );
};
